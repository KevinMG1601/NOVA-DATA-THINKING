import { describe, expect, it } from 'vitest';
import { clampRect, cornersFromRect, DEFAULT_RECT, FULL_RECT, moveCrop, resizeCrop, resizeFreeCrop } from './cropRect';

describe('recorte rectangular', () => {
  it('parte de un recuadro alineado', () => {
    const [topLeft, topRight, bottomRight, bottomLeft] = cornersFromRect(DEFAULT_RECT);
    expect(topLeft.y).toBe(topRight.y);
    expect(bottomLeft.y).toBe(bottomRight.y);
    expect(topLeft.x).toBe(bottomLeft.x);
    expect(topRight.x).toBe(bottomRight.x);
  });

  it('al mover un lado el recuadro sigue siendo un cuadrado', () => {
    const next = resizeCrop(DEFAULT_RECT, 'e', { x: 0.7, y: 0.4 });
    expect(next.w).toBeCloseTo(next.h);
    expect(next.w).toBeCloseTo(0.6);
    const [topLeft, topRight, bottomRight, bottomLeft] = cornersFromRect(next);
    expect(topLeft.y).toBeCloseTo(topRight.y);
    expect(bottomLeft.y).toBeCloseTo(bottomRight.y);
    expect(topLeft.x).toBeCloseTo(bottomLeft.x);
    expect(topRight.x).toBeCloseTo(bottomRight.x);
  });

  it('no deja el recuadro fuera de la foto', () => {
    const moved = moveCrop(DEFAULT_RECT, 0.8, 0.8);
    expect(moved.x + moved.w).toBeLessThanOrEqual(1);
    expect(moved.y + moved.h).toBeLessThanOrEqual(1);
    expect(clampRect({ x: -0.2, y: -0.2, w: 0.3, h: 0.3 })).toEqual({ x: 0, y: 0, w: 0.3, h: 0.3 });
  });

  it('endereza un recuadro invertido y no lo deja más chico que el mínimo', () => {
    expect(clampRect({ x: 0.5, y: 0.4, w: -0.2, h: -0.2 })).toEqual({ x: 0.3, y: 0.2, w: 0.2, h: 0.2 });
    expect(clampRect({ x: 0, y: 0, w: 0.01, h: 0.01 })).toEqual({ x: 0, y: 0, w: 0.08, h: 0.08 });
  });

  it('al tirar de un lado o una esquina el recorte sigue cuadrado y dentro de la foto', () => {
    const north = resizeCrop(DEFAULT_RECT, 'n', { x: 0.5, y: 0.4 });
    const corner = resizeCrop(DEFAULT_RECT, 'se', { x: 0.6, y: 0.5 });
    for (const next of [north, corner]) {
      expect(next.w).toBeCloseTo(next.h);
      expect(next.x).toBeGreaterThanOrEqual(0);
      expect(next.y).toBeGreaterThanOrEqual(0);
      expect(next.x + next.w).toBeLessThanOrEqual(1);
      expect(next.y + next.h).toBeLessThanOrEqual(1);
    }
    expect(north.y).toBeCloseTo(0.4);
    expect(north.h).toBeCloseTo(0.5);
    expect(corner).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
  });

  it('el recorte de la foto completa puede cubrir todo el ancho y el alto', () => {
    expect(FULL_RECT).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    const next = resizeFreeCrop(FULL_RECT, 'e', { x: 0.7, y: 0.4 });
    expect(next).toEqual({ x: 0, y: 0, w: 0.7, h: 1 });
  });
});

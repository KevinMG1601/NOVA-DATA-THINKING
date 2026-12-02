import { describe, expect, it } from 'vitest';
import { applyHomography, distance, homographyTo, outputSize } from './perspectiveCrop';

const rectangle = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 5 },
  { x: 0, y: 5 },
];

describe('homographyTo', () => {
  it('mapea identidad sobre el mismo rectángulo', () => {
    const h = homographyTo(rectangle, rectangle);
    expect(applyHomography(h, 0, 0).x).toBeCloseTo(0, 6);
    expect(applyHomography(h, 0, 0).y).toBeCloseTo(0, 6);
    expect(applyHomography(h, 10, 5).x).toBeCloseTo(10, 6);
    expect(applyHomography(h, 10, 5).y).toBeCloseTo(5, 6);
    expect(applyHomography(h, 5, 2.5).x).toBeCloseTo(5, 6);
    expect(applyHomography(h, 5, 2.5).y).toBeCloseTo(2.5, 6);
  });

  it('escala un destino grande hacia el documento original', () => {
    const dest = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ];
    const h = homographyTo(rectangle, dest);
    const mapped = applyHomography(h, 50, 25);
    expect(mapped.x).toBeCloseTo(5, 6);
    expect(mapped.y).toBeCloseTo(2.5, 6);
  });
});

describe('outputSize', () => {
  it('usa la distancia de los lados y respeta el máximo', () => {
    expect(distance(rectangle[0]!, rectangle[1]!)).toBe(10);
    expect(outputSize(rectangle, 8)).toEqual({ width: 32, height: 32 });
    expect(outputSize([
      { x: 0, y: 0 },
      { x: 2000, y: 0 },
      { x: 2000, y: 1000 },
      { x: 0, y: 1000 },
    ], 1000)).toEqual({ width: 1000, height: 500 });
  });
});

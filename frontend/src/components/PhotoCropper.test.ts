import { describe, expect, it } from 'vitest';
import { DEFAULT_CORNERS } from './PhotoCropper';

describe('recorte de fotografías', () => {
  it('parte de un recuadro de cuatro esquinas alineadas', () => {
    expect(DEFAULT_CORNERS).toHaveLength(4);
    expect(DEFAULT_CORNERS.map((point) => `${point.x},${point.y}`)).toEqual([
      '0.1,0.1',
      '0.9,0.1',
      '0.9,0.9',
      '0.1,0.9',
    ]);
    const [topLeft, , bottomRight] = DEFAULT_CORNERS;
    expect(bottomRight.x - topLeft.x).toBeCloseTo(bottomRight.y - topLeft.y);
  });
});

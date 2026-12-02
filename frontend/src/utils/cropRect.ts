export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CropHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const DEFAULT_RECT: CropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
export const FULL_RECT: CropRect = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.08;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function clampRect(rect: CropRect): CropRect {
  let { x, y, w, h } = rect;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  const size = clamp(Math.min(w, h), MIN, 1);
  x = clamp(x, 0, 1 - size);
  y = clamp(y, 0, 1 - size);
  return { x, y, w: size, h: size };
}

export function cornersFromRect(rect: CropRect) {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ];
}

export function clampFreeRect(rect: CropRect): CropRect {
  let { x, y, w, h } = rect;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  w = clamp(w, MIN, 1);
  h = clamp(h, MIN, 1);
  x = clamp(x, 0, 1 - w);
  y = clamp(y, 0, 1 - h);
  return { x, y, w, h };
}

export function moveFreeCrop(start: CropRect, dx: number, dy: number): CropRect {
  return clampFreeRect({ ...start, x: start.x + dx, y: start.y + dy });
}

export function resizeFreeCrop(start: CropRect, handle: CropHandle, point: { x: number; y: number }): CropRect {
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const x = clamp(point.x, 0, 1);
  const y = clamp(point.y, 0, 1);
  const next = { ...start };
  if (handle.includes('w')) {
    next.x = x;
    next.w = right - x;
  } else if (handle.includes('e')) {
    next.w = x - start.x;
  }
  if (handle.includes('n')) {
    next.y = y;
    next.h = bottom - y;
  } else if (handle.includes('s')) {
    next.h = y - start.y;
  }
  return clampFreeRect(next);
}

export function moveCrop(start: CropRect, dx: number, dy: number): CropRect {
  return clampRect({
    ...start,
    x: start.x + dx,
    y: start.y + dy,
  });
}

export function resizeCrop(start: CropRect, handle: CropHandle, point: { x: number; y: number }): CropRect {
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const cx = start.x + start.w / 2;
  const cy = start.y + start.h / 2;
  const x = clamp(point.x, 0, 1);
  const y = clamp(point.y, 0, 1);

  if (handle === 'e' || handle === 'w') {
    const size = handle === 'e' ? Math.max(MIN, x - start.x) : Math.max(MIN, right - x);
    return clampRect({
      x: handle === 'e' ? start.x : right - size,
      y: cy - size / 2,
      w: size,
      h: size,
    });
  }
  if (handle === 'n' || handle === 's') {
    const size = handle === 's' ? Math.max(MIN, y - start.y) : Math.max(MIN, bottom - y);
    return clampRect({
      x: cx - size / 2,
      y: handle === 's' ? start.y : bottom - size,
      w: size,
      h: size,
    });
  }

  const oppX = handle.includes('w') ? right : start.x;
  const oppY = handle.includes('n') ? bottom : start.y;
  const size = Math.max(MIN, Math.abs(x - oppX), Math.abs(y - oppY));
  return clampRect({
    x: handle.includes('w') ? oppX - size : oppX,
    y: handle.includes('n') ? oppY - size : oppY,
    w: size,
    h: size,
  });
}

export const CROP_HANDLES: Array<{ id: CropHandle; className: string; label: string }> = [
  { id: 'nw', className: 'nw', label: 'Esquina superior izquierda' },
  { id: 'n', className: 'n', label: 'Lado superior' },
  { id: 'ne', className: 'ne', label: 'Esquina superior derecha' },
  { id: 'e', className: 'e', label: 'Lado derecho' },
  { id: 'se', className: 'se', label: 'Esquina inferior derecha' },
  { id: 's', className: 's', label: 'Lado inferior' },
  { id: 'sw', className: 'sw', label: 'Esquina inferior izquierda' },
  { id: 'w', className: 'w', label: 'Lado izquierdo' },
];

export interface Point {
  x: number;
  y: number;
}

function gaussian(matrix: number[][], vector: number[]): number[] {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index] ?? 0]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row]?.[column] ?? 0) > Math.abs(rows[pivot]?.[column] ?? 0)) pivot = row;
    }
    const current = rows[column];
    const swapped = rows[pivot];
    if (!current || !swapped) throw new Error('No se pudo recortar la foto.');
    rows[column] = swapped;
    rows[pivot] = current;
    const divisor = rows[column]?.[column] ?? 0;
    if (Math.abs(divisor) < 1e-10) throw new Error('Ajusta las cuatro esquinas e inténtalo de nuevo.');
    for (let col = column; col <= size; col += 1) {
      const line = rows[column];
      if (line) line[col] = (line[col] ?? 0) / divisor;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row]?.[column] ?? 0;
      for (let col = column; col <= size; col += 1) {
        const line = rows[row];
        if (line) line[col] = (line[col] ?? 0) - factor * (rows[column]?.[col] ?? 0);
      }
    }
  }
  return rows.map((row) => row[size] ?? 0);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function outputSize(corners: Point[], maxEdge = 1200): { width: number; height: number } {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners;
  if (!topLeft || !topRight || !bottomRight || !bottomLeft) {
    return { width: 900, height: 1200 };
  }
  const width = Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight));
  const height = Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight));
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1));
  return {
    width: Math.max(32, Math.round(width * scale)),
    height: Math.max(32, Math.round(height * scale)),
  };
}

/** Homography that maps destination pixels onto the source quad. */
export function homographyTo(src: Point[], dst: Point[]): number[] {
  const matrix: number[][] = [];
  const vector: number[] = [];
  for (let index = 0; index < 4; index += 1) {
    const from = dst[index];
    const to = src[index];
    if (!from || !to) throw new Error('Faltan las cuatro esquinas.');
    matrix.push([from.x, from.y, 1, 0, 0, 0, -to.x * from.x, -to.x * from.y]);
    vector.push(to.x);
    matrix.push([0, 0, 0, from.x, from.y, 1, -to.y * from.x, -to.y * from.y]);
    vector.push(to.y);
  }
  return [...gaussian(matrix, vector), 1];
}

export function applyHomography(h: number[], x: number, y: number): Point {
  const w = (h[6] ?? 0) * x + (h[7] ?? 0) * y + (h[8] ?? 1);
  return {
    x: ((h[0] ?? 0) * x + (h[1] ?? 0) * y + (h[2] ?? 0)) / w,
    y: ((h[3] ?? 0) * x + (h[4] ?? 0) * y + (h[5] ?? 0)) / w,
  };
}

function sourceSize(source: HTMLCanvasElement | ImageBitmap | HTMLImageElement): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  return { width: source.width, height: source.height };
}

function sample(data: Uint8ClampedArray, width: number, height: number, x: number, y: number): [number, number, number, number] {
  if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) return [255, 255, 255, 255];
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const dx = x - x0;
  const dy = y - y0;
  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x0 + 1) * 4;
  const i01 = ((y0 + 1) * width + x0) * 4;
  const i11 = ((y0 + 1) * width + x0 + 1) * 4;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return [0, 1, 2, 3].map((channel) => {
    const top = mix(data[i00 + channel] ?? 0, data[i10 + channel] ?? 0, dx);
    const bottom = mix(data[i01 + channel] ?? 0, data[i11 + channel] ?? 0, dx);
    return mix(top, bottom, dy);
  }) as [number, number, number, number];
}

export function warpPerspective(
  source: HTMLCanvasElement | ImageBitmap | HTMLImageElement,
  corners: Point[],
): HTMLCanvasElement {
  const { width, height } = outputSize(corners);
  const size = sourceSize(source);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size.width;
  srcCanvas.height = size.height;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('No se pudo recortar la foto.');
  srcCtx.drawImage(source, 0, 0);
  const src = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const dest = document.createElement('canvas');
  dest.width = width;
  dest.height = height;
  const destCtx = dest.getContext('2d');
  if (!destCtx) throw new Error('No se pudo recortar la foto.');
  const out = destCtx.createImageData(width, height);
  const h = homographyTo(corners, [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ]);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const mapped = applyHomography(h, x + 0.5, y + 0.5);
      const pixel = sample(src.data, srcCanvas.width, srcCanvas.height, mapped.x, mapped.y);
      const index = (y * width + x) * 4;
      out.data[index] = pixel[0];
      out.data[index + 1] = pixel[1];
      out.data[index + 2] = pixel[2];
      out.data[index + 3] = 255;
    }
  }
  destCtx.putImageData(out, 0, 0);
  return dest;
}

export async function cropImageFile(file: File, corners: Point[]): Promise<File> {
  const bitmap = await loadBitmap(file);
  const canvas = warpPerspective(bitmap, corners);
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error('No se pudo guardar el recorte.');
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '-scan.jpg', { type: 'image/jpeg' });
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        return fileToImage(file);
      }
    }
  }
  return fileToImage(file);
}

function fileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo leer la foto.'));
    image.src = URL.createObjectURL(file);
  });
}

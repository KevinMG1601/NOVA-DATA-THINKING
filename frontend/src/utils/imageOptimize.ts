export async function fileFingerprint(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function canvasToFile(canvas: HTMLCanvasElement, name: string, type: string, quality: number): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo comprimir la imagen.'));
        return;
      }
      resolve(new File([blob], name.replace(/\.[^.]+$/, type === 'image/png' ? '.png' : '.jpg'), { type }));
    }, type, quality);
  });
}

export async function optimizeImage(file: File, maxEdge = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const type = file.type === 'image/png' && !file.name.toLowerCase().endsWith('.jpg') ? 'image/jpeg' : 'image/jpeg';
  return canvasToFile(canvas, file.name, type, quality);
}

export async function makeThumbnail(file: File, maxEdge = 480): Promise<File> {
  return optimizeImage(file, maxEdge, 0.72);
}

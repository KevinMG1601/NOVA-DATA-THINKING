export const GALLERY_IMAGE_ERROR = 'Esta foto está en un formato que el celular no puede mostrar. Usa Cámara en la app o elige un JPG o PNG.';

export function isHeicFile(file: Pick<File, 'type' | 'name'>): boolean {
  const type = file.type.toLowerCase();
  return type === 'image/heic' || type === 'image/heif' || type === 'image/heic-sequence' || type === 'image/heif-sequence' || /\.(heic|heif)$/i.test(file.name);
}

export function looksLikeImage(file: Pick<File, 'type' | 'name'>): boolean {
  return file.type.startsWith('image/') || isHeicFile(file);
}

export async function prepareGalleryImage(file: File): Promise<File> {
  if (!isHeicFile(file)) return file;
  if (typeof createImageBitmap !== 'function') throw new Error(GALLERY_IMAGE_ERROR);
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context || bitmap.width < 1 || bitmap.height < 1) {
      bitmap.close();
      throw new Error(GALLERY_IMAGE_ERROR);
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error(GALLERY_IMAGE_ERROR);
    const name = file.name.replace(/\.(heic|heif)$/i, '') || 'foto';
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
  } catch (error) {
    if (error instanceof Error && error.message === GALLERY_IMAGE_ERROR) throw error;
    throw new Error(GALLERY_IMAGE_ERROR);
  }
}

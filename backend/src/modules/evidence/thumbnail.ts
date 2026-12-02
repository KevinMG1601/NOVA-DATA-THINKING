import sharp from 'sharp';

const THUMB_EDGE = 480;

export async function makeThumbnail(buffer: Buffer, mime: string): Promise<Buffer | null> {
  if (mime !== 'image/jpeg' && mime !== 'image/png') return null;
  try {
    return await sharp(buffer, { failOn: 'none' })
      .rotate()
      .resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 72 })
      .toBuffer();
  } catch {
    return null;
  }
}

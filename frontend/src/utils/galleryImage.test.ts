import { describe, expect, it } from 'vitest';
import { isHeicFile, looksLikeImage } from './galleryImage';

describe('fotos de galería', () => {
  it('reconoce HEIC y HEIF aunque el celular no informe el tipo', () => {
    expect(isHeicFile({ type: 'image/heic', name: 'foto.jpg' })).toBe(true);
    expect(isHeicFile({ type: '', name: 'IMG_2044.HEIC' })).toBe(true);
    expect(isHeicFile({ type: 'image/jpeg', name: 'foto.jpg' })).toBe(false);
  });

  it('trata un HEIC sin tipo como imagen', () => {
    expect(looksLikeImage({ type: '', name: 'foto.heif' })).toBe(true);
    expect(looksLikeImage({ type: 'application/pdf', name: 'cierre.pdf' })).toBe(false);
  });
});

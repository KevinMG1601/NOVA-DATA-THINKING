import { describe, expect, it } from 'vitest';
import { clipboardImageFiles, pasteGoesToText } from './clipboardPaste';

describe('pegar una foto', () => {
  it('toma JPEG y PNG del portapapeles', () => {
    const jpeg = new File(['a'], 'foto.jpg', { type: 'image/jpeg' });
    const png = new File(['b'], 'foto.png', { type: 'image/png' });
    const pdf = new File(['c'], 'doc.pdf', { type: 'application/pdf' });
    const files = clipboardImageFiles([
      { type: jpeg.type, getAsFile: () => jpeg },
      { type: pdf.type, getAsFile: () => pdf },
      { type: png.type, getAsFile: () => png },
      { type: 'text/plain', getAsFile: () => null },
    ]);
    expect(files).toEqual([jpeg, png]);
  });

  it('no toma el pegado cuando el foco está en un campo de texto', () => {
    const field = { closest: (selector: string) => (selector.includes('input') ? {} : null) };
    const button = { closest: () => null };
    expect(pasteGoesToText(field as unknown as EventTarget)).toBe(true);
    expect(pasteGoesToText(button as unknown as EventTarget)).toBe(false);
    expect(pasteGoesToText(null)).toBe(false);
  });
});

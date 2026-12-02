import { describe, expect, it } from 'vitest';
import { displayGallery, evidenceKey, gallerySlots, patchItem } from './EvidenceGallery';

describe('galería con el mismo id repetido', () => {
  it('conserva las dos fotos cuando el id se repite y las etiquetas cambian', () => {
    const visible = gallerySlots([
      { id: 'ev-1', label: 'Cierre datáfono' },
      { id: 'ev-1', label: 'Foto de transferencia' },
    ]);
    const loaded = patchItem(
      patchItem([], visible[0]!, visible[0]!.slot, { thumb: 'blob:datáfono' }),
      visible[1]!,
      visible[1]!.slot,
      { thumb: 'blob:transferencia' },
    );
    const display = displayGallery(visible, loaded);

    expect(display.map((item) => evidenceKey(item.id, item.slot))).toEqual(['0:ev-1', '1:ev-1']);
    expect(new Set(display.map((item) => evidenceKey(item.id, item.slot))).size).toBe(2);
    expect(display.map((item) => item.label)).toEqual(['Cierre datáfono', 'Foto de transferencia']);
    expect(display.map((item) => item.thumb)).toEqual(['blob:datáfono', 'blob:transferencia']);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_CASH_PHOTO_LIMITS, MAX_CARD_PHOTOS, MAX_NOTES_EVIDENCE, MAX_TRANSFER_PHOTOS } from '@/types';

describe('topes de evidencias del cuadre', () => {
  it('el fallback es 150 transferencias, 4 de datáfono y 4 soportes de notas', () => {
    expect(DEFAULT_CASH_PHOTO_LIMITS).toEqual({ transfer: 150, card: 4, notes: 4 });
    expect(MAX_TRANSFER_PHOTOS).toBe(150);
    expect(MAX_NOTES_EVIDENCE).toBe(4);
    expect(MAX_CARD_PHOTOS).toBe(4);
  });
});

import { describe, expect, it } from 'vitest';
import { evidencePath } from '@/services/evidenceService';
import { createLimiter } from './asyncLimit';

describe('evidencePath', () => {
  it('pide miniatura y el cuadre para no repetir la búsqueda', () => {
    expect(evidencePath('abc', 'thumb', 'cash-1')).toBe('/api/evidence/abc?size=thumb&cash=cash-1');
    expect(evidencePath('abc', 'full', 'cash-1')).toBe('/api/evidence/abc?cash=cash-1');
  });
});

describe('createLimiter', () => {
  it('no deja más de 4 descargas a la vez', async () => {
    const limit = createLimiter(4);
    let active = 0;
    let peak = 0;
    const jobs = Array.from({ length: 8 }, () => limit(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    }));
    await Promise.all(jobs);
    expect(peak).toBe(4);
  });
});

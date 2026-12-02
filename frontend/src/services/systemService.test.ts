import { describe, expect, it } from 'vitest';
import { backupFallbackName } from '@/services/systemService';

describe('nombre de respaldo del backup', () => {
  it('usa la fecha de Bogotá y la extensión .dump', () => {
    expect(backupFallbackName(new Date('2026-12-02T03:30:00.000Z'))).toBe('operacion-2026-12-01.dump');
    expect(backupFallbackName(new Date('2026-12-01T17:05:00.000Z'))).toBe('operacion-2026-12-01.dump');
  });
});

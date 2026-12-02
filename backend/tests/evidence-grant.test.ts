import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { clearCashGrants, readCashGrant, writeCashGrant } from '../src/modules/evidence/evidence-grant.js';
import { makeThumbnail } from '../src/modules/evidence/thumbnail.js';

describe('permiso de fotos de un cuadre', () => {
  it('recuerda los ids del cuadre y no vuelve a buscarlos', () => {
    clearCashGrants();
    writeCashGrant('tesoreria', 'cash-1', ['foto-a', 'foto-b'], 1_000);
    expect(readCashGrant('tesoreria', 'cash-1', 'foto-a', 1_000)).toBe(true);
    expect(readCashGrant('tesoreria', 'cash-1', 'otra', 1_000)).toBe(false);
    expect(readCashGrant('tesoreria', 'cash-1', 'foto-a', 40_000)).toBeNull();
  });
});

describe('miniatura', () => {
  it('reduce una imagen grande y no toca un pdf', async () => {
    const source = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: '#336699' },
    }).jpeg().toBuffer();
    const thumb = await makeThumbnail(source, 'image/jpeg');
    expect(thumb).toBeTruthy();
    const meta = await sharp(thumb!).metadata();
    expect(meta.width).toBeLessThanOrEqual(480);
    expect(meta.height).toBeLessThanOrEqual(480);
    expect(await makeThumbnail(Buffer.from('%PDF-1.4'), 'application/pdf')).toBeNull();
  });
});

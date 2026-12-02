import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEvidenceStore } from '../src/modules/evidence/evidence.store.js';

describe('evidence store', () => {
  it('escribe y lee un archivo por id', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'evidence-'));
    const store = createEvidenceStore(dir);
    const payload = Buffer.from('foto-de-prueba');
    await store.write('abc123', payload);
    expect(await store.read('abc123')).toEqual(payload);
    expect(await readFile(path.join(dir, 'abc123'))).toEqual(payload);
    await rm(dir, { recursive: true, force: true });
  });

  it('devuelve null si el archivo no existe', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'evidence-'));
    const store = createEvidenceStore(dir);
    expect(await store.read('fff000')).toBeNull();
    await rm(dir, { recursive: true, force: true });
  });

  it('rechaza un id inseguro', async () => {
    const store = createEvidenceStore('/tmp');
    expect(() => store.filePath('../etc/passwd')).toThrow('inválido');
  });
});

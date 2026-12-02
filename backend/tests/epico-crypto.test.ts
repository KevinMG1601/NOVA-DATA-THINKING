import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/env.js', () => ({
  env: { APP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') },
  assertRuntimeEnv: () => undefined,
}));

import { encryptSecret, decryptSecret, isEncrypted } from '../src/shared/crypto.js';

describe('crypto de credenciales', () => {
  it('cifra y descifra de ida y vuelta', () => {
    const secreto = 'Logan1302.';
    const enc = encryptSecret(secreto);
    expect(enc).not.toContain(secreto);
    expect(isEncrypted(enc)).toBe(true);
    expect(decryptSecret(enc)).toBe(secreto);
  });

  it('produce textos cifrados distintos cada vez (IV aleatorio)', () => {
    expect(encryptSecret('x')).not.toBe(encryptSecret('x'));
  });

  it('falla si el texto cifrado fue alterado', () => {
    const enc = encryptSecret('secreto');
    const tampered = enc.slice(0, -2) + (enc.endsWith('A') ? 'BB' : 'AA');
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

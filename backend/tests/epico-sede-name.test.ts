import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/env.js', () => ({
  env: { APP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') },
  assertRuntimeEnv: () => undefined,
}));

import type { DbClient } from '../src/config/database.js';
import { loadEnabledSedes } from '../src/modules/epico/epico.settings.js';
import { encryptSecret } from '../src/shared/crypto.js';

describe('nombre de sede en Epico', () => {
  it('el dashboard usa el nombre actual de la sede, no el que quedó guardado', async () => {
    const db = {
      appSetting: {
        findUnique: async () => ({
          value: [{
            branchId: 'centro',
            nombre: 'Sede Centro',
            baseUrl: 'https://ejemplo.epico.app',
            username: 'kevinmg',
            passwordEnc: encryptSecret('clave'),
            enabled: true,
          }],
        }),
      },
      branch: {
        findMany: async () => [{ id: 'centro', name: 'Vipasa' }],
      },
    } as unknown as DbClient;

    const sedes = await loadEnabledSedes(db);
    expect(sedes.map((sede) => sede.nombre)).toEqual(['Vipasa']);
  });
});

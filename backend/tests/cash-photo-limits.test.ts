import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { uniqueEvidenceIds } from '../src/modules/cuadres/cash-input.js';
import {
  getCashPhotoLimits,
  parseCashPhotoLimits,
  saveCashPhotoLimits,
} from '../src/modules/system/cash-photo-limits.js';
import { AppError } from '../src/shared/errors.js';
import { DEFAULT_CASH_PHOTO_LIMITS, type AuthUser } from '../src/shared/types.js';
import { cashPhotoLimitsSchema } from '../src/modules/validation-schemas.js';

function user(role: AuthUser['role']): AuthUser {
  return { id: role, name: role, email: `${role}@test.local`, role, branches: ['norte'], active: true };
}

function settingsDb(value: unknown = null) {
  let stored = value;
  return {
    appSetting: {
      findUnique: async () => (stored == null ? null : { key: 'cash_photo_limits', value: stored }),
      upsert: async ({ create }: { create: { value: unknown } }) => {
        stored = create.value;
        return { key: 'cash_photo_limits', value: stored };
      },
    },
    auditLog: {
      create: async () => ({ id: 1 }),
    },
  } as unknown as DbClient;
}

describe('límites de fotos del cuadre', () => {
  it('sin fila usa 150 transferencias, 4 de datáfono y 4 de notas', async () => {
    expect(parseCashPhotoLimits(null)).toEqual(DEFAULT_CASH_PHOTO_LIMITS);
    await expect(getCashPhotoLimits(settingsDb(), user('cajero'))).resolves.toEqual({
      transfer: 150,
      card: 4,
      notes: 4,
    });
  });

  it('el superadmin guarda 150 y el cajero no puede escribir', async () => {
    const db = settingsDb();
    await expect(saveCashPhotoLimits(db, user('superadmin'), { transfer: 150, card: 4, notes: 4 })).resolves.toEqual({
      transfer: 150,
      card: 4,
      notes: 4,
    });
    await expect(saveCashPhotoLimits(db, user('cajero'), { transfer: 200, card: 4, notes: 4 })).rejects.toThrow(AppError);
    await expect(saveCashPhotoLimits(db, user('administrador'), { transfer: 200, card: 4, notes: 4 })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('crear con 151 transferencias y tope 150 falla; 150 pasa', () => {
    const ids = Array.from({ length: 150 }, (_, index) => `id-${index}`);
    expect(uniqueEvidenceIds(ids, 150, 'Máximo 150 fotos de transferencias.')).toHaveLength(150);
    expect(() => uniqueEvidenceIds([...ids, 'extra'], 150, 'Máximo 150 fotos de transferencias.')).toThrow(
      /Máximo 150 fotos de transferencias/,
    );
  });

  it('PATCH rechaza 0, 501 y campos extra', () => {
    expect(() => cashPhotoLimitsSchema.parse({ transfer: 0, card: 4, notes: 4 })).toThrow();
    expect(() => cashPhotoLimitsSchema.parse({ transfer: 501, card: 4, notes: 4 })).toThrow();
    expect(() => cashPhotoLimitsSchema.parse({ transfer: 150, card: 4, notes: 4, extra: true })).toThrow();
    expect(cashPhotoLimitsSchema.parse({ transfer: 150, card: 4, notes: 4 })).toEqual({
      transfer: 150,
      card: 4,
      notes: 4,
    });
  });
});

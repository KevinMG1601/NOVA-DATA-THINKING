import { describe, expect, it, vi } from 'vitest';
import { authorize } from '../src/middleware/authorize.js';
import type { Request, Response } from 'express';
import type { AuthUser } from '../src/shared/types.js';

function user(role: AuthUser['role']): AuthUser {
  return { id: 'u', name: 'U', email: '', role, branches: ['norte'], active: true };
}

describe('authorize', () => {
  it('permite superadmin en cualquier ruta', () => {
    const next = vi.fn();
    authorize('administrador')({ user: user('superadmin') } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('bloquea un rol no autorizado', () => {
    const next = vi.fn();
    authorize('tesoreria')({ user: user('cajero') } as Request, {} as Response, next);
    expect(next.mock.calls[0]?.[0]).toMatchObject({ status: 403 });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    FIREBASE_PROJECT_ID: 'nova-demo',
    FIREBASE_API_KEY: '',
    corsOrigins: ['http://localhost:5173'],
    LOG_LEVEL: 'silent',
    PORT: 3000,
    NODE_ENV: 'test',
  },
  assertRuntimeEnv: () => undefined,
}));

vi.mock('../src/config/database.js', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    $queryRaw: vi.fn(),
  },
}));

import { prisma } from '../src/config/database.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { putDemoSession, resetDemoSessions } from '../src/modules/auth/demo-sessions.js';
import type { Request, Response } from 'express';

function mockReq(headers: Record<string, string>): Request {
  return {
    header: (name: string) => headers[name.toLowerCase()],
  } as Request;
}

describe('authenticate', () => {
  beforeEach(() => {
    resetDemoSessions();
    vi.mocked(prisma.user.findUnique).mockReset();
  });

  it('exige bearer token', async () => {
    const next = vi.fn();
    await authenticate(mockReq({}), {} as Response, next);
    expect(next.mock.calls[0]?.[0]).toMatchObject({ status: 401 });
  });

  it('rechaza un UID sin perfil SQL activo', async () => {
    putDemoSession('tok', 'ghost');
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    const next = vi.fn();
    await authenticate(mockReq({ authorization: 'Bearer tok' }), {} as Response, next);
    expect(next.mock.calls[0]?.[0]).toMatchObject({ status: 403 });
  });

  it('asigna el usuario autenticado', async () => {
    putDemoSession('tok', 'cajero');
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'cajero',
      name: 'Laura',
      email: '',
      role: 'cajero',
      branches: ['norte'],
      active: true,
      notifyCash: true,
      notifyLosses: true,
      notifyExpenses: true,
    });
    const req = mockReq({ authorization: 'Bearer tok' });
    const next = vi.fn();
    await authenticate(req, {} as Response, next);
    expect(req.user?.id).toBe('cajero');
    expect(next).toHaveBeenCalledWith();
  });
});

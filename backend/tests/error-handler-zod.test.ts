import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { errorHandler } from '../src/middleware/error-handler.js';
import { cashCreateSchema } from '../src/modules/validation-schemas.js';

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('errorHandler Zod', () => {
  it('incluye el campo que falló para no volver a cegar el envío del cajero', () => {
    let caught: ZodError | undefined;
    try {
      cashCreateSchema.parse({
        branch: 'norte',
        date: '2026-09-25',
        shift: 'Mañana',
        cash: 150000,
        card: 80000,
        transfer: 25000,
        notes: 'Test cash',
        pos_evidence: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        transfer_items_typo: [],
      });
    } catch (error) {
      caught = error as ZodError;
    }
    expect(caught).toBeInstanceOf(ZodError);

    const res = mockRes();
    errorHandler(
      caught!,
      { requestId: 't', originalUrl: '/api/cash' } as never,
      res as never,
      vi.fn(),
    );

    expect(res.statusCode).toBe(400);
    const body = res.body as { error: string; code: string; details: Array<{ path: string }> };
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.error).toContain('transfer_items_typo');
    expect(body.details.some((row) => row.path.includes('transfer_items_typo'))).toBe(true);
  });
});

describe('errorHandler Prisma', () => {
  it('un registro duplicado responde 409 con un mensaje claro', async () => {
    const { Prisma } = await import('@prisma/client');
    const duplicate = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['branch', 'date', 'shift', 'cashier'] },
    });
    const res = mockRes();
    errorHandler(duplicate, { requestId: 't', originalUrl: '/api/cash/draft' } as never, res as never, vi.fn());
    expect(res.statusCode).toBe(409);
    expect((res.body as { code: string }).code).toBe('CONFLICT');
  });
});

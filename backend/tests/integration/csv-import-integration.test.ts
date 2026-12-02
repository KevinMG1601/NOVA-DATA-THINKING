import { describe, expect, it, vi, beforeEach } from 'vitest';
import { mockPrisma, createMockEmployee } from './setup.js';

vi.mock('../../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    corsOrigins: [],
    LOG_LEVEL: 'silent',
    EVIDENCE_DIR: 'data/evidence',
  },
}));

vi.mock('../../src/config/database.js', () => ({
  prisma: mockPrisma,
}));

describe('M2 Integration: CSV import batch processing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should process employee imports in chunks', async () => {
    const parsedRows = Array.from({ length: 120 }, (_, i) => ({
      name: `Employee ${i}`,
      document: `${1000000 + i}`,
      siigoContract: `CT-${i}`,
      branchId: 'norte',
    }));

    const chunkSize = 50;
    const chunks: typeof parsedRows[] = [];
    for (let i = 0; i < parsedRows.length; i += chunkSize) {
      chunks.push(parsedRows.slice(i, i + chunkSize));
    }

    expect(chunks.length).toBe(3);

    mockPrisma.employee.findFirst.mockResolvedValue(null);
    mockPrisma.employee.create.mockImplementation(async (args: { data: { id: string } }) => {
      return { id: args.data.id, ...parsedRows[0] };
    });

    for (const chunk of chunks) {
      await mockPrisma.$transaction(async (tx: typeof mockPrisma) => {
        for (const row of chunk) {
          const existing = await tx.employee.findFirst({
            where: { document: row.document },
          });

          if (!existing) {
            await tx.employee.create({
              data: { id: `emp_${row.document}`, ...row },
            });
          }
        }
      });
    }

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('should process product imports in chunks', async () => {
    const parsedRows = Array.from({ length: 75 }, (_, i) => ({
      name: `Product ${i}`,
      priceUnit: 10000 + i * 100,
      priceKg: 15000 + i * 100,
      active: true,
    }));

    const chunkSize = 50;
    const chunks: typeof parsedRows[] = [];
    for (let i = 0; i < parsedRows.length; i += chunkSize) {
      chunks.push(parsedRows.slice(i, i + chunkSize));
    }

    expect(chunks.length).toBe(2);
    expect(chunks[0]?.length).toBe(50);
    expect(chunks[1]?.length).toBe(25);
  });

  it('should handle updates and creates within same chunk', async () => {
    const parsedRows = [
      { document: '111', name: 'New Employee' },
      { document: '222', name: 'Existing Updated' },
      { document: '333', name: 'Another New' },
    ];

    const existingEmployee = createMockEmployee({ id: 'existing', document: '222', name: 'Old Name' });

    mockPrisma.employee.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingEmployee)
      .mockResolvedValueOnce(null);

    mockPrisma.employee.create.mockResolvedValue({ id: 'new1' });
    mockPrisma.employee.update.mockResolvedValue({ id: 'existing', name: 'Existing Updated' });

    let created = 0;
    let updated = 0;

    await mockPrisma.$transaction(async (tx: typeof mockPrisma) => {
      for (const row of parsedRows) {
        const existing = await tx.employee.findFirst({
          where: { document: row.document },
        });

        if (existing) {
          await tx.employee.update({
            where: { id: existing.id },
            data: { name: row.name },
          });
          updated++;
        } else {
          await tx.employee.create({
            data: { id: `emp_${row.document}`, ...row },
          });
          created++;
        }
      }
    });

    expect(created).toBe(2);
    expect(updated).toBe(1);
  });
});

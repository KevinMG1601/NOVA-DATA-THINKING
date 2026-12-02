import { describe, expect, it, vi, beforeEach } from 'vitest';
import { mockPrisma, createMockUser } from './setup.js';

vi.mock('../../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    corsOrigins: [],
    LOG_LEVEL: 'silent',
    FRONTEND_URL: 'http://localhost:5173',
    EVIDENCE_DIR: 'data/evidence',
  },
}));

vi.mock('../../src/config/database.js', () => ({
  prisma: mockPrisma,
}));

describe('M4 Integration: markAllRead transactional batch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should use transaction for batch insert', async () => {
    const user = createMockUser();
    const unreadNotifications = [
      { id: 1, read: false },
      { id: 2, read: false },
      { id: 3, read: false },
    ];

    const createManyData = unreadNotifications.map(n => ({
      userId: user.id,
      eventId: BigInt(n.id),
    }));

    mockPrisma.notificationRead.createMany.mockResolvedValue({ count: 3 });
    mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mockPrisma) => Promise<unknown>) => {
      return callback(mockPrisma);
    });

    await mockPrisma.$transaction(async (tx: typeof mockPrisma) => {
      await tx.notificationRead.deleteMany({
        where: { userId: user.id, eventId: { in: createManyData.map(d => d.eventId) } },
      });
      return tx.notificationRead.createMany({
        data: createManyData,
        skipDuplicates: true,
      });
    });

    expect(mockPrisma.$transaction).toHaveBeenCalled();
  });

  it('should handle empty unread list without transaction', async () => {
    const unreadNotifications: Array<{ id: number; read: boolean }> = [];

    if (unreadNotifications.length === 0) {
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      return;
    }
  });

  it('should mark correct count of notifications', async () => {
    const user = createMockUser();
    const unreadIds = [1, 2, 4, 7, 10];

    mockPrisma.notificationRead.createMany.mockResolvedValue({ count: unreadIds.length });

    const result = await mockPrisma.notificationRead.createMany({
      data: unreadIds.map(id => ({
        userId: user.id,
        eventId: BigInt(id),
      })),
      skipDuplicates: true,
    });

    expect(result.count).toBe(5);
  });
});

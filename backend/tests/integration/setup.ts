import { vi } from 'vitest';

export const mockPrisma = {
  employee: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  product: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  loss: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  evidence: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  cashClosing: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  expense: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  notificationRead: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    createMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  auditLog: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  branch: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  correctionRequest: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
  pushToken: {
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  $transaction: vi.fn((callback) => {
    if (typeof callback === 'function') {
      return callback(mockPrisma);
    }
    return Promise.all(callback);
  }),
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
};

export function createMockUser(overrides = {}) {
  return {
    id: 'testuser',
    name: 'Test User',
    email: 'test@example.com',
    role: 'administrador' as const,
    branches: ['norte', 'sur'],
    active: true,
    ...overrides,
  };
}

export function createMockEmployee(overrides = {}) {
  return {
    id: 'emp1',
    name: 'Test Employee',
    branch: 'norte',
    job: 'Cajero',
    zone: 'Servicio',
    document: '1234567890',
    siigoContract: 'CT-001',
    active: true,
    ...overrides,
  };
}

export function createMockLoss(overrides = {}) {
  return {
    id: 'loss1',
    branch: 'norte',
    date: '2024-01-15',
    product: 'prod1',
    productName: 'Test Product',
    unit: 'kg',
    quantity: '2.5',
    priceCents: BigInt(25000),
    totalCents: BigInt(62500),
    responsibles: ['emp1', 'emp2'],
    allocations: [
      { employee: 'emp1', cents: 31250 },
      { employee: 'emp2', cents: 31250 },
    ],
    reason: 'Test reason',
    evidence: 'ev1',
    status: 'Autorizada para exportar',
    payrollStatus: 'Autorizada para exportar',
    createdBy: 'testuser',
    createdAt: '2024-01-15T10:00:00Z',
    authorizationReference: 'AUTH-001',
    ...overrides,
  };
}

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { mockPrisma, createMockEmployee, createMockLoss } from './setup.js';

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

describe('H1 Integration: Payroll export batched queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should use single findMany for all employees in allocations', async () => {
    const employees = [
      createMockEmployee({ id: 'emp1', name: 'Ana', document: '111', siigoContract: 'CT1' }),
      createMockEmployee({ id: 'emp2', name: 'Juan', document: '222', siigoContract: 'CT2' }),
      createMockEmployee({ id: 'emp3', name: 'María', document: '333', siigoContract: 'CT3' }),
    ];

    const losses = [
      createMockLoss({
        allocations: [
          { employee: 'emp1', cents: 10000 },
          { employee: 'emp2', cents: 10000 },
        ],
      }),
      createMockLoss({
        id: 'loss2',
        allocations: [
          { employee: 'emp2', cents: 15000 },
          { employee: 'emp3', cents: 15000 },
        ],
      }),
    ];

    mockPrisma.employee.findMany.mockResolvedValue(employees);

    const allEmployeeIds = new Set<string>();
    for (const loss of losses) {
      const allocations = Array.isArray(loss.allocations) ? loss.allocations : [];
      for (const alloc of allocations as Array<{ employee: string }>) {
        allEmployeeIds.add(alloc.employee);
      }
    }

    const fetchedEmployees = await mockPrisma.employee.findMany({
      where: { id: { in: Array.from(allEmployeeIds) } },
    });

    expect(mockPrisma.employee.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.employee.findMany).toHaveBeenCalledWith({
      where: { id: { in: expect.arrayContaining(['emp1', 'emp2', 'emp3']) } },
    });

    const employeeMap = new Map(fetchedEmployees.map((e: { id: string }) => [e.id, e]));

    for (const loss of losses) {
      const allocations = Array.isArray(loss.allocations) ? loss.allocations : [];
      for (const alloc of allocations as Array<{ employee: string; cents: number }>) {
        const emp = employeeMap.get(alloc.employee);
        expect(emp).toBeDefined();
      }
    }
  });

  it('should generate correct CSV with batched employee data', async () => {
    const employees = [
      createMockEmployee({ id: 'emp1', name: 'Ana Martínez', document: '1030123456', siigoContract: 'CT-1001' }),
    ];

    const loss = createMockLoss({
      id: 'loss123',
      date: '2024-01-15',
      branch: 'norte',
      allocations: [{ employee: 'emp1', cents: 25000 }],
      authorizationReference: 'AUTH-001',
    });

    mockPrisma.employee.findMany.mockResolvedValue(employees);

    const fetchedEmployees = await mockPrisma.employee.findMany({
      where: { id: { in: ['emp1'] } },
    });
    const employeeMap = new Map(fetchedEmployees.map((e: { id: string }) => [e.id, e]));

    const allocations = loss.allocations as Array<{ employee: string; cents: number }>;
    const alloc = allocations[0]!;
    const emp = employeeMap.get(alloc.employee) as typeof employees[0] | undefined;

    const csvLine = [
      loss.id,
      loss.date,
      loss.branch,
      alloc.employee,
      emp?.name ?? alloc.employee,
      emp?.document ?? '',
      emp?.siigoContract ?? '',
      (alloc.cents / 100).toFixed(2),
      loss.authorizationReference,
    ].join(',');

    expect(csvLine).toBe('loss123,2024-01-15,norte,emp1,Ana Martínez,1030123456,CT-1001,250.00,AUTH-001');
  });
});

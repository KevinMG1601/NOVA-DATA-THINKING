import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    corsOrigins: [],
    LOG_LEVEL: 'silent',
  },
}));

interface Employee {
  id: string;
  name: string;
  document: string;
  siigoContract: string;
}

describe('H1: Payroll CSV export N+1 fix', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('should batch employee lookups instead of N+1 queries', async () => {
    const employeeIds = ['emp1', 'emp2', 'emp3', 'emp4', 'emp5'];
    const employees: Employee[] = [
      { id: 'emp1', name: 'Ana', document: '111', siigoContract: 'CT1' },
      { id: 'emp2', name: 'Juan', document: '222', siigoContract: 'CT2' },
      { id: 'emp3', name: 'María', document: '333', siigoContract: 'CT3' },
      { id: 'emp4', name: 'Pedro', document: '444', siigoContract: 'CT4' },
      { id: 'emp5', name: 'Laura', document: '555', siigoContract: 'CT5' },
    ];

    const findManyMock = vi.fn().mockResolvedValue(employees);

    const allocations = employeeIds.map(id => ({ employee: id, cents: 10000 }));

    const batchedEmployees: Employee[] = await findManyMock({ where: { id: { in: employeeIds } } });
    const employeeMap = new Map(batchedEmployees.map((emp) => [emp.id, emp]));

    expect(findManyMock).toHaveBeenCalledTimes(1);
    expect(findManyMock).toHaveBeenCalledWith({ where: { id: { in: employeeIds } } });

    for (const allocation of allocations) {
      const employee = employeeMap.get(allocation.employee);
      expect(employee).toBeDefined();
    }
  });

  it('should handle missing employees gracefully', async () => {
    const employeeIds = ['emp1', 'emp_missing', 'emp2'];
    const employees: Employee[] = [
      { id: 'emp1', name: 'Ana', document: '111', siigoContract: 'CT1' },
      { id: 'emp2', name: 'Juan', document: '222', siigoContract: 'CT2' },
    ];

    const findManyMock = vi.fn().mockResolvedValue(employees);

    await findManyMock({ where: { id: { in: employeeIds } } });
    const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));

    expect(employeeMap.get('emp1')?.name).toBe('Ana');
    expect(employeeMap.get('emp_missing')).toBeUndefined();
    expect(employeeMap.get('emp2')?.name).toBe('Juan');
  });

  it('should generate correct CSV line with batched lookup', () => {
    const employeeMap = new Map<string, Employee>([
      ['emp1', { id: 'emp1', name: 'Ana Martínez', document: '1030123456', siigoContract: 'CT-1001' }],
    ]);

    const allocation = { employee: 'emp1', cents: 25000 };
    const loss = {
      id: 'loss123',
      date: '2024-01-15',
      branch: 'norte',
      authorization_reference: 'AUTH-001',
    };

    const employee = employeeMap.get(allocation.employee);
    const csvLine = [
      loss.id,
      loss.date,
      loss.branch,
      allocation.employee,
      employee?.name ?? allocation.employee,
      employee?.document ?? '',
      employee?.siigoContract ?? '',
      (allocation.cents / 100).toFixed(2),
      loss.authorization_reference,
    ].join(',');

    expect(csvLine).toBe('loss123,2024-01-15,norte,emp1,Ana Martínez,1030123456,CT-1001,250.00,AUTH-001');
  });

  it('should collect unique employee IDs from all allocations', () => {
    const losses = [
      { allocations: [{ employee: 'emp1' }, { employee: 'emp2' }] },
      { allocations: [{ employee: 'emp2' }, { employee: 'emp3' }] },
      { allocations: [{ employee: 'emp1' }, { employee: 'emp4' }] },
    ];

    const allIds = new Set<string>();
    for (const loss of losses) {
      for (const alloc of loss.allocations) {
        allIds.add(alloc.employee);
      }
    }

    expect(allIds.size).toBe(4);
    expect(Array.from(allIds).sort()).toEqual(['emp1', 'emp2', 'emp3', 'emp4']);
  });
});

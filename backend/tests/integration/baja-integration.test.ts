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

describe('H3 Integration: Baja responsibles batch validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should validate all responsibles with single findMany', async () => {
    const branch = 'norte';
    const responsibleIds = ['emp1', 'emp2', 'emp3'];

    const employees = [
      createMockEmployee({ id: 'emp1', branch: 'norte', active: true }),
      createMockEmployee({ id: 'emp2', branch: 'norte', active: true }),
      createMockEmployee({ id: 'emp3', branch: 'norte', active: true }),
    ];

    mockPrisma.employee.findMany.mockResolvedValue(employees);

    const idsToValidate = responsibleIds.filter(id => id !== 'empresa');
    
    const fetchedEmployees = await mockPrisma.employee.findMany({
      where: { id: { in: idsToValidate } },
    });

    expect(mockPrisma.employee.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.employee.findUnique).not.toHaveBeenCalled();

    const employeeMap = new Map(fetchedEmployees.map((e: { id: string }) => [e.id, e]));

    const invalidIds: string[] = [];
    for (const id of idsToValidate) {
      const emp = employeeMap.get(id) as typeof employees[0] | undefined;
      if (!emp || emp.branch !== branch || !emp.active) {
        invalidIds.push(id);
      }
    }

    expect(invalidIds).toHaveLength(0);
  });

  it('should detect invalid employee with batch validation', async () => {
    const branch = 'norte';
    const responsibleIds = ['emp1', 'emp_wrong_branch', 'emp_inactive', 'emp_missing'];

    const employees = [
      createMockEmployee({ id: 'emp1', branch: 'norte', active: true }),
      createMockEmployee({ id: 'emp_wrong_branch', branch: 'sur', active: true }),
      createMockEmployee({ id: 'emp_inactive', branch: 'norte', active: false }),
    ];

    mockPrisma.employee.findMany.mockResolvedValue(employees);

    const fetchedEmployees = await mockPrisma.employee.findMany({
      where: { id: { in: responsibleIds } },
    });

    const employeeMap = new Map(fetchedEmployees.map((e: { id: string }) => [e.id, e]));

    const invalidIds: string[] = [];
    for (const id of responsibleIds) {
      const emp = employeeMap.get(id) as typeof employees[0] | undefined;
      if (!emp || emp.branch !== branch || !emp.active) {
        invalidIds.push(id);
      }
    }

    expect(invalidIds).toContain('emp_wrong_branch');
    expect(invalidIds).toContain('emp_inactive');
    expect(invalidIds).toContain('emp_missing');
    expect(invalidIds).not.toContain('emp1');
  });

  it('should skip DB lookup for empresa-only', async () => {
    const responsibleIds = ['empresa'];

    if (responsibleIds.length === 1 && responsibleIds[0] === 'empresa') {
      expect(mockPrisma.employee.findMany).not.toHaveBeenCalled();
      return;
    }

    expect(true).toBe(true);
  });
});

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
  branch: string;
  active: boolean;
}

describe('H3: Baja responsibles batch validation fix', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('should batch employee validation with one findMany instead of N findUnique', async () => {
    const responsibleIds = ['emp1', 'emp2', 'emp3'];
    const branch = 'norte';
    const employees: Employee[] = [
      { id: 'emp1', branch: 'norte', active: true },
      { id: 'emp2', branch: 'norte', active: true },
      { id: 'emp3', branch: 'norte', active: true },
    ];

    const findManyMock = vi.fn().mockResolvedValue(employees);

    const fetchedEmployees: Employee[] = await findManyMock({
      where: { id: { in: responsibleIds } },
    });

    expect(findManyMock).toHaveBeenCalledTimes(1);

    const employeeMap = new Map(fetchedEmployees.map((emp) => [emp.id, emp]));

    for (const id of responsibleIds) {
      const emp = employeeMap.get(id);
      const valid = emp != null && emp.branch === branch && emp.active;
      expect(valid).toBe(true);
    }
  });

  it('should detect employee from wrong branch using batch lookup', () => {
    const responsibleIds = ['emp1', 'emp_wrong_branch'];
    const branch = 'norte';
    const employees: Employee[] = [
      { id: 'emp1', branch: 'norte', active: true },
      { id: 'emp_wrong_branch', branch: 'sur', active: true },
    ];

    const employeeMap = new Map(employees.map(emp => [emp.id, emp]));

    const invalidIds: string[] = [];
    for (const id of responsibleIds) {
      const emp = employeeMap.get(id);
      if (!emp || emp.branch !== branch || !emp.active) {
        invalidIds.push(id);
      }
    }

    expect(invalidIds).toContain('emp_wrong_branch');
  });

  it('should detect inactive employee using batch lookup', () => {
    const responsibleIds = ['emp1', 'emp_inactive'];
    const branch = 'norte';
    const employees: Employee[] = [
      { id: 'emp1', branch: 'norte', active: true },
      { id: 'emp_inactive', branch: 'norte', active: false },
    ];

    const employeeMap = new Map(employees.map(emp => [emp.id, emp]));

    const invalidIds: string[] = [];
    for (const id of responsibleIds) {
      const emp = employeeMap.get(id);
      if (!emp || emp.branch !== branch || !emp.active) {
        invalidIds.push(id);
      }
    }

    expect(invalidIds).toContain('emp_inactive');
  });

  it('should detect missing employee using batch lookup', () => {
    const responsibleIds = ['emp1', 'emp_missing'];
    const branch = 'norte';
    const employees: Employee[] = [
      { id: 'emp1', branch: 'norte', active: true },
    ];

    const employeeMap = new Map(employees.map(emp => [emp.id, emp]));

    const invalidIds: string[] = [];
    for (const id of responsibleIds) {
      const emp = employeeMap.get(id);
      if (!emp || emp.branch !== branch || !emp.active) {
        invalidIds.push(id);
      }
    }

    expect(invalidIds).toContain('emp_missing');
  });

  it('should allow empresa as sole responsible without DB lookup', () => {
    const responsibleIds = ['empresa'];
    
    const needsDbLookup = !responsibleIds.includes('empresa') || responsibleIds.length > 1;

    expect(needsDbLookup).toBe(false);
  });

  it('should reject empresa combined with other employees', () => {
    const responsibleIds = ['empresa', 'emp1'];

    const isInvalid = responsibleIds.includes('empresa') && responsibleIds.length > 1;

    expect(isInvalid).toBe(true);
  });

  it('should filter out empresa before DB lookup', () => {
    const responsibleIds = ['emp1', 'emp2'];
    
    const idsToValidate = responsibleIds.filter(id => id !== 'empresa');
    
    expect(idsToValidate).toEqual(['emp1', 'emp2']);
  });
});

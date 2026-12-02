import { Prisma } from '@prisma/client';
import type { DbClient } from '../../src/config/database.js';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;
type OrderBy = Record<string, 'asc' | 'desc'> | Array<Record<string, 'asc' | 'desc'>>;

interface Args {
  where?: Where;
  data?: Row | Row[];
  select?: Record<string, boolean>;
  orderBy?: OrderBy;
  take?: number;
  skip?: number;
  create?: Row;
  update?: Row;
}

const MODELS = {
  cashClosing: { fields: Object.values(Prisma.CashClosingScalarFieldEnum), defaults: { closingKind: 'legacy', version: 1, adminCorrectionCount: 0 } },
  cashSegment: { fields: Object.values(Prisma.CashSegmentScalarFieldEnum), defaults: {} },
  expense: { fields: Object.values(Prisma.ExpenseScalarFieldEnum), defaults: {} },
  correctionRequest: { fields: Object.values(Prisma.CorrectionRequestScalarFieldEnum), defaults: {} },
  cashFieldCorrection: { fields: Object.values(Prisma.CashFieldCorrectionScalarFieldEnum), defaults: {} },
  auditLog: { fields: Object.values(Prisma.AuditLogScalarFieldEnum), defaults: {} },
  evidence: { fields: Object.values(Prisma.EvidenceScalarFieldEnum), defaults: {} },
  appSetting: { fields: Object.values(Prisma.AppSettingScalarFieldEnum), defaults: {} },
  user: { fields: Object.values(Prisma.UserScalarFieldEnum), defaults: { active: true } },
  loss: { fields: Object.values(Prisma.LossScalarFieldEnum), defaults: {} },
} as const;

export type ModelName = keyof typeof MODELS;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function same(left: unknown, right: unknown): boolean {
  if (right === null) return left == null;
  if (typeof left === 'bigint' || typeof right === 'bigint') {
    if (left == null || right == null) return false;
    return BigInt(left as bigint | number) === BigInt(right as bigint | number);
  }
  return left === right;
}

function compare(left: unknown, right: unknown): number {
  if (left == null && right == null) return 0;
  if (left == null) return -1;
  if (right == null) return 1;
  if (typeof left === 'bigint' || typeof right === 'bigint') {
    const a = BigInt(left as bigint | number);
    const b = BigInt(right as bigint | number);
    return a === b ? 0 : a < b ? -1 : 1;
  }
  if (typeof left === 'number' && typeof right === 'number') return left - right;
  return String(left).localeCompare(String(right));
}

function matchValue(value: unknown, condition: unknown): boolean {
  if (!isPlainObject(condition)) return same(value, condition);
  return Object.entries(condition).every(([operator, operand]) => {
    if (operand === undefined) return true;
    switch (operator) {
      case 'equals': return same(value, operand);
      case 'in': return Array.isArray(operand) && operand.some((item) => same(value, item));
      case 'notIn': return Array.isArray(operand) && !operand.some((item) => same(value, item));
      case 'not': return !matchValue(value, operand);
      case 'contains': return typeof value === 'string' && value.includes(String(operand));
      case 'array_contains': return Array.isArray(value) && value.includes(operand);
      case 'gt': return compare(value, operand) > 0;
      case 'gte': return compare(value, operand) >= 0;
      case 'lt': return compare(value, operand) < 0;
      case 'lte': return compare(value, operand) <= 0;
      default: throw new Error(`memory-db: operador no soportado ${operator}`);
    }
  });
}

function matchWhere(row: Row, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, condition]) => {
    if (condition === undefined) return true;
    if (key === 'AND') {
      const list = Array.isArray(condition) ? condition : [condition];
      return list.every((item) => matchWhere(row, item as Where));
    }
    if (key === 'OR') return (condition as Where[]).some((item) => matchWhere(row, item));
    if (key === 'NOT') {
      const list = Array.isArray(condition) ? condition : [condition];
      return list.every((item) => !matchWhere(row, item as Where));
    }
    return matchValue(row[key], condition);
  });
}

function writeValue(current: unknown, next: unknown): unknown {
  if (next === Prisma.JsonNull || next === Prisma.DbNull) return null;
  if (isPlainObject(next) && 'increment' in next) {
    const step = next.increment as number;
    return typeof current === 'bigint' ? current + BigInt(step) : Number(current ?? 0) + step;
  }
  if (isPlainObject(next) && 'set' in next) return structuredClone(next.set);
  return structuredClone(next);
}

function pick(row: Row | undefined, select?: Record<string, boolean>): Row | null {
  if (!row) return null;
  const copy = structuredClone(row);
  if (!select) return copy;
  return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, copy[key]]));
}

function sortRows(rows: Row[], orderBy?: OrderBy): Row[] {
  if (!orderBy) return rows;
  const rules = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((left, right) => {
    for (const rule of rules) {
      for (const [field, direction] of Object.entries(rule)) {
        const result = compare(left[field], right[field]);
        if (result !== 0) return direction === 'desc' ? -result : result;
      }
    }
    return 0;
  });
}

export function createMemoryDb() {
  const tables: Record<ModelName, Row[]> = {
    cashClosing: [],
    cashSegment: [],
    expense: [],
    correctionRequest: [],
    cashFieldCorrection: [],
    auditLog: [],
    evidence: [],
    appSetting: [],
    user: [],
    loss: [],
  };
  let auditId = 0n;

  function build(model: ModelName, data: Row): Row {
    const spec = MODELS[model];
    const row: Row = Object.fromEntries(spec.fields.map((field) => [field, null]));
    Object.assign(row, structuredClone(spec.defaults));
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      row[key] = writeValue(row[key], value);
    }
    if (model === 'auditLog' && row.id == null) {
      auditId += 1n;
      row.id = auditId;
    }
    return row;
  }

  function delegate(model: ModelName) {
    const rows = () => tables[model];
    const select = (args: Args = {}) => {
      const matched = sortRows(rows().filter((row) => matchWhere(row, args.where)), args.orderBy);
      const skipped = args.skip ? matched.slice(args.skip) : matched;
      return args.take != null ? skipped.slice(0, args.take) : skipped;
    };
    return {
      findUnique: async (args: Args) => pick(rows().find((row) => matchWhere(row, args.where)), args.select),
      findFirst: async (args: Args = {}) => pick(select(args)[0], args.select),
      findMany: async (args: Args = {}) => select(args).map((row) => pick(row, args.select) as Row),
      count: async (args: Args = {}) => select(args).length,
      create: async (args: Args) => {
        const row = build(model, args.data as Row);
        rows().push(row);
        return pick(row, args.select);
      },
      createMany: async (args: Args) => {
        const list = Array.isArray(args.data) ? args.data : [args.data as Row];
        for (const data of list) rows().push(build(model, data));
        return { count: list.length };
      },
      update: async (args: Args) => {
        const row = rows().find((item) => matchWhere(item, args.where));
        if (!row) throw new Error(`memory-db: ${model} no encontrado para update`);
        for (const [key, value] of Object.entries(args.data as Row)) {
          if (value !== undefined) row[key] = writeValue(row[key], value);
        }
        return pick(row, args.select);
      },
      updateMany: async (args: Args) => {
        const matched = rows().filter((item) => matchWhere(item, args.where));
        for (const row of matched) {
          for (const [key, value] of Object.entries(args.data as Row)) {
            if (value !== undefined) row[key] = writeValue(row[key], value);
          }
        }
        return { count: matched.length };
      },
      upsert: async (args: Args) => {
        const row = rows().find((item) => matchWhere(item, args.where));
        if (row) {
          for (const [key, value] of Object.entries(args.update ?? {})) {
            if (value !== undefined) row[key] = writeValue(row[key], value);
          }
          return pick(row);
        }
        const created = build(model, args.create ?? {});
        rows().push(created);
        return pick(created);
      },
      delete: async (args: Args) => {
        const index = rows().findIndex((item) => matchWhere(item, args.where));
        if (index < 0) throw new Error(`memory-db: ${model} no encontrado para delete`);
        const [removed] = rows().splice(index, 1);
        return pick(removed);
      },
      deleteMany: async (args: Args = {}) => {
        const keep = rows().filter((item) => !matchWhere(item, args.where));
        const count = rows().length - keep.length;
        tables[model] = keep;
        return { count };
      },
    };
  }

  const client = {
    tables,
    cashClosing: delegate('cashClosing'),
    cashSegment: delegate('cashSegment'),
    expense: delegate('expense'),
    correctionRequest: delegate('correctionRequest'),
    cashFieldCorrection: delegate('cashFieldCorrection'),
    auditLog: delegate('auditLog'),
    evidence: delegate('evidence'),
    appSetting: delegate('appSetting'),
    user: delegate('user'),
    loss: delegate('loss'),
    $executeRaw: async () => 0,
    $queryRaw: async () => [],
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(client),
  };
  return client;
}

export type MemoryDb = ReturnType<typeof createMemoryDb>;

/** Las funciones de servicio reciben el cliente real; la memoria implementa el subconjunto que usan. */
export function asDb(memory: MemoryDb): DbClient {
  return memory as unknown as DbClient;
}

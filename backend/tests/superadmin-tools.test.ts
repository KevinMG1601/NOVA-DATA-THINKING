import { describe, expect, it } from 'vitest';
import { AppError } from '../src/shared/errors.js';
import { CASH_CANCELLED, CASH_CONFIRMED, CASH_CREATED, CASH_DRAFT, CASH_REVIEWED } from '../src/shared/types.js';
import { cashEditGate, revertConfirmedStatus } from '../src/modules/cuadres/superadmin-cash.js';
import { buildVpsMetrics, formatBytes, formatUptime, usedPercent, type VpsSample } from '../src/modules/system/vps-metrics.js';

const sample = (patch: Partial<VpsSample> = {}): VpsSample => ({
  hostname: 'vps-01',
  platform: 'linux',
  arch: 'x64',
  cpuCount: 4,
  loadAvg: [1.25, 0.8, 0.4],
  uptimeSeconds: 90_061,
  totalMemoryBytes: 8 * 1024 * 1024 * 1024,
  freeMemoryBytes: 2 * 1024 * 1024 * 1024,
  processRssBytes: 180 * 1024 * 1024,
  diskTotalBytes: 100 * 1024 * 1024 * 1024,
  diskFreeBytes: 25 * 1024 * 1024 * 1024,
  collectedAt: '2026-10-05T13:00:00.000Z',
  ...patch,
});

describe('revertir un cuadre confirmado', () => {
  it('devuelve el cuadre confirmado a la revisión de tesorería', () => {
    expect(revertConfirmedStatus(CASH_CONFIRMED)).toBe(CASH_REVIEWED);
  });

  it('rechaza revertir un cuadre que no está confirmado', () => {
    for (const status of [CASH_DRAFT, CASH_CREATED, CASH_REVIEWED, CASH_CANCELLED]) {
      expect(() => revertConfirmedStatus(status)).toThrow(AppError);
      try {
        revertConfirmedStatus(status);
      } catch (error) {
        expect((error as AppError).status).toBe(409);
        expect((error as AppError).message).toMatch(/confirmado/);
      }
    }
  });
});

describe('cambiar la fecha en cualquier estado', () => {
  const statuses = [CASH_DRAFT, CASH_CREATED, CASH_REVIEWED, CASH_CONFIRMED, CASH_CANCELLED];

  it('el superadmin cambia solo la fecha aunque el cuadre esté confirmado o anulado', () => {
    for (const status of statuses) {
      expect(() => cashEditGate({ role: 'superadmin', status, fields: ['date'], inAdminQueue: false })).not.toThrow();
    }
  });

  it('un cuadre confirmado no acepta otros campos', () => {
    expect(() => cashEditGate({
      role: 'superadmin',
      status: CASH_CONFIRMED,
      fields: ['date', 'cash'],
      inAdminQueue: false,
    })).toThrow(/solo puedes cambiar la fecha/i);
  });

  it('un cuadre anulado no acepta corregir valores', () => {
    expect(() => cashEditGate({
      role: 'superadmin',
      status: CASH_CANCELLED,
      fields: ['cash'],
      inAdminQueue: false,
    })).toThrow(/anulado/);
  });

  it('tesorería no cambia la fecha', () => {
    expect(() => cashEditGate({
      role: 'tesoreria',
      status: CASH_REVIEWED,
      fields: ['date'],
      inAdminQueue: false,
      inTreasuryQueue: true,
    })).toThrow(AppError);
  });

  it('tesorería corrige valores solo en su cola', () => {
    expect(() => cashEditGate({
      role: 'tesoreria',
      status: CASH_REVIEWED,
      fields: ['cash'],
      inAdminQueue: false,
      inTreasuryQueue: true,
    })).not.toThrow();
    expect(() => cashEditGate({
      role: 'tesoreria',
      status: CASH_CREATED,
      fields: ['cash'],
      inAdminQueue: true,
      inTreasuryQueue: false,
    })).toThrow(/tesorería solo corrige/i);
  });

  it('el administrador corrige durante su revisión y no en la del cajero', () => {
    expect(() => cashEditGate({
      role: 'administrador',
      status: CASH_CREATED,
      fields: ['card'],
      inAdminQueue: true,
    })).not.toThrow();
    expect(() => cashEditGate({
      role: 'administrador',
      status: 'Corrección solicitada al cajero',
      fields: ['card'],
      inAdminQueue: false,
    })).toThrow(/asignada/i);
  });
});

describe('métricas de la VPS', () => {
  it('calcula memoria, disco, carga y tiempo encendido', () => {
    const metrics = buildVpsMetrics(sample());
    expect(metrics.hostname).toBe('vps-01');
    expect(metrics.cpu_count).toBe(4);
    expect(metrics.load).toEqual({ one: 1.25, five: 0.8, fifteen: 0.4 });
    expect(metrics.uptime_label).toBe('1 d 1 h 1 min');
    expect(metrics.memory.used_percent).toBe(75);
    expect(metrics.memory.used_label).toBe('6 GB');
    expect(metrics.memory.free_label).toBe('2 GB');
    expect(metrics.disk?.used_percent).toBe(75);
    expect(metrics.disk?.free_label).toBe('25 GB');
    expect(metrics.process_rss_label).toBe('180 MB');
  });

  it('deja el disco en blanco si el sistema no lo informa', () => {
    const metrics = buildVpsMetrics(sample({ diskTotalBytes: null, diskFreeBytes: null }));
    expect(metrics.disk).toBeNull();
  });

  it('no pasa de 100 % ni muestra negativos', () => {
    expect(usedPercent(150, 100)).toBe(100);
    expect(usedPercent(-10, 100)).toBe(0);
    expect(usedPercent(10, 0)).toBe(0);
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatUptime(0)).toBe('0 min');
    expect(formatUptime(Number.NaN)).toBe('0 min');
  });
});

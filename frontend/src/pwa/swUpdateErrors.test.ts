import { describe, expect, it, vi, beforeEach } from 'vitest';
import { onSwUpdateError, reportSwUpdateError, resetSwUpdateErrorStateForTests } from './swUpdateErrors';

describe('swUpdateErrors', () => {
  beforeEach(() => {
    resetSwUpdateErrorStateForTests();
  });

  it('loguea y notifica una sola vez dentro del cooldown', () => {
    const handler = vi.fn();
    const log = vi.fn();
    onSwUpdateError(handler);
    let t = 1_000;
    reportSwUpdateError(new Error('offline'), () => t, log);
    reportSwUpdateError(new Error('offline'), () => t + 1000, log);
    expect(log).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenCalledTimes(1);
    t = 1_000 + 60_000;
    reportSwUpdateError(new Error('offline'), () => t, log);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('deja de avisar al desuscribirse y no rompe si no hay handler', () => {
    const handler = vi.fn();
    const log = vi.fn();
    const unsubscribe = onSwUpdateError(handler);
    unsubscribe();
    reportSwUpdateError(new Error('offline'), () => 5_000, log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
  });

  it('el segundo handler reemplaza al primero', () => {
    const first = vi.fn();
    const second = vi.fn();
    onSwUpdateError(first);
    onSwUpdateError(second);
    reportSwUpdateError(new Error('offline'), () => 5_000, vi.fn());
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_TOKEN_KEY } from '@/config/constants';
import { clearDemoToken, getDemoToken, isDemoTokenKey, setDemoToken } from './demoSession';

describe('demoSession store aislado', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
      removeItem: (k: string) => { data.delete(k); },
    });
  });

  it('usa únicamente la clave demo documentada', () => {
    expect(isDemoTokenKey(DEMO_TOKEN_KEY)).toBe(true);
    expect(isDemoTokenKey('firebase-id-token')).toBe(false);
    setDemoToken('demo-abc');
    expect(getDemoToken()).toBe('demo-abc');
    expect(sessionStorage.getItem(DEMO_TOKEN_KEY)).toBe('demo-abc');
  });

  it('clear elimina solo el token demo', () => {
    setDemoToken('x');
    clearDemoToken();
    expect(getDemoToken()).toBeNull();
  });

  it('si sessionStorage falla, leer y borrar no lanzan', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => undefined,
      removeItem: () => { throw new Error('blocked'); },
    });
    expect(getDemoToken()).toBeNull();
    expect(() => clearDemoToken()).not.toThrow();
  });
});

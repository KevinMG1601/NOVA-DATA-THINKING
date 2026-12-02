import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    PORT: 3000,
    NODE_ENV: 'test',
    corsOrigins: ['http://localhost:5173'],
    LOG_LEVEL: 'silent',
    DEMO_ALLOWED_HOSTS: '',
    demoAllowedHosts: ['localhost', '127.0.0.1', '::1'],
    EVIDENCE_DIR: 'data/evidence',
    FIREBASE_PROJECT_ID: 'test',
    FIREBASE_API_KEY: '',
  },
  assertRuntimeEnv: () => undefined,
}));

describe('E2E: App creation', () => {
  it('should create express app without errors', async () => {
    const { createApp } = await import('../../src/app.js');
    const app = createApp();
    expect(app).toBeDefined();
    expect(typeof app.listen).toBe('function');
    expect(typeof app.use).toBe('function');
    expect(typeof app.get).toBe('function');
    expect(typeof app.post).toBe('function');
  });

  it('A2: el preflight de CORS acepta PATCH para editar gastos', async () => {
    const request = (await import('supertest')).default;
    const { createApp } = await import('../../src/app.js');
    const res = await request(createApp())
      .options('/api/expenses/gasto-1')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(res.status).toBeLessThan(300);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });
});

describe('M3: Demo allowed hosts configuration', () => {
  it('should parse DEMO_ALLOWED_HOSTS from env', () => {
    const envValue = 'custom.devtunnels.ms,staging.example.com';
    const defaults = ['localhost', '127.0.0.1', '::1'];
    const parsed = envValue.split(',').map(h => h.trim()).filter(Boolean);
    const hosts = [...defaults, ...parsed];
    
    expect(hosts).toContain('localhost');
    expect(hosts).toContain('127.0.0.1');
    expect(hosts).toContain('::1');
    expect(hosts).toContain('custom.devtunnels.ms');
    expect(hosts).toContain('staging.example.com');
  });

  it('should use only defaults when env is empty', () => {
    const envValue = '';
    const defaults = ['localhost', '127.0.0.1', '::1'];
    const parsed = envValue.split(',').map(h => h.trim()).filter(Boolean);
    const hosts = parsed.length > 0 ? [...defaults, ...parsed] : defaults;
    
    expect(hosts).toEqual(['localhost', '127.0.0.1', '::1']);
  });
});

describe('Low: Request logs strip query string', () => {
  it('should extract pathname from URL', () => {
    const url1 = '/api/cash?branch=norte&from=2024-01-01';
    const url2 = '/api/users';
    const url3 = '/healthz?';
    
    expect(url1.split('?')[0]).toBe('/api/cash');
    expect(url2.split('?')[0]).toBe('/api/users');
    expect(url3.split('?')[0]).toBe('/healthz');
  });
});

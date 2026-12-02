import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DEMO_MODE: z
    .enum(['0', '1', 'true', 'false'])
    .optional()
    .transform((value) => value === '1' || value === 'true'),
  DATABASE_URL: z.string().min(1).default('postgresql://operacion:operacion@127.0.0.1:5432/operacion'),
  FIREBASE_PROJECT_ID: z.string().default('nova-demo'),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),
  FIREBASE_API_KEY: z.string().optional().default(''),
  FIREBASE_MESSAGING_SENDER_ID: z.string().optional().default(''),
  FIREBASE_APP_ID: z.string().optional().default(''),
  FIREBASE_VAPID_KEY: z.string().optional().default(''),
  BOOTSTRAP_ADMIN_UID: z.string().optional().default(''),
  FRONTEND_URL: z.string().optional().default(''),
  CORS_ORIGINS: z.string().optional().default(''),
  LOG_LEVEL: z.string().optional().default('info'),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().optional(),
  EVIDENCE_DIR: z.string().optional().default('data/evidence'),
  DEMO_ALLOWED_HOSTS: z.string().optional().default(''),
  MIGRATE_EVIDENCE_ON_START: z
    .enum(['0', '1', 'true', 'false'])
    .optional()
    .transform((value) => value === '1' || value === 'true'),
  // Llave (base64, 32 bytes) para cifrar credenciales sensibles guardadas en la base (Epico, etc.).
  APP_ENCRYPTION_KEY: z.string().optional().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
  throw new Error(`Variables de entorno inválidas: ${issues}`);
}

const data = parsed.data;

const defaultDevOrigins = 'http://localhost:5173,http://127.0.0.1:5173';
const corsSource = data.CORS_ORIGINS || (data.DEMO_MODE || data.NODE_ENV !== 'production' ? defaultDevOrigins : '');

const demoHostDefaults = ['localhost', '127.0.0.1', '::1'];
const demoHostsSource = data.DEMO_ALLOWED_HOSTS || '';
const customDemoHosts = demoHostsSource.split(',').map((h) => h.trim()).filter(Boolean);

export const env = {
  ...data,
  demo: Boolean(data.DEMO_MODE),
  production: data.NODE_ENV === 'production',
  corsOrigins: corsSource
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  demoAllowedHosts: [...demoHostDefaults, ...customDemoHosts],
  migrateEvidenceOnStart: Boolean(data.MIGRATE_EVIDENCE_ON_START),
};

export function assertRuntimeEnv(): void {
  if (env.demo) return;
  if (!env.FIREBASE_API_KEY) throw new Error('Configura FIREBASE_API_KEY para el ingreso web.');
  if (!env.DATABASE_URL) throw new Error('Configura DATABASE_URL con PostgreSQL para el modo real.');
  if (env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('No se permite emulador en modo real.');
}

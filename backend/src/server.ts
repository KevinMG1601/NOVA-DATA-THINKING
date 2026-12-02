import { assertRuntimeEnv, env } from './config/env.js';
import { prisma } from './config/database.js';
import { initFirebase } from './config/firebase.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { bootstrap } from './modules/bootstrap.js';
import { seedDemo } from './modules/demo-seed.js';
import { migrateEvidenceToDisk } from './modules/evidence/evidence.store.js';

assertRuntimeEnv();
initFirebase();
await bootstrap();
if (env.migrateEvidenceOnStart) {
  await migrateEvidenceToDisk(prisma);
}
if (env.demo && process.env.SEED_DEMO === '1') {
  await seedDemo();
}

const app = createApp();
const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT, demo: env.demo }, 'api_started');
});

async function shutdown(): Promise<void> {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void shutdown();
});
process.on('SIGINT', () => {
  void shutdown();
});

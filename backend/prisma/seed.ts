import { seedDemo } from '../src/modules/demo-seed.js';
import { prisma } from '../src/config/database.js';

await seedDemo();
await prisma.$disconnect();

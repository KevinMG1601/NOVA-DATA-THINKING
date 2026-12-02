import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { ensure } from '../shared/errors.js';

export async function bootstrap(): Promise<void> {
  if (env.demo) return;
  const owner = await prisma.user.findUnique({ where: { id: 'owner' } });
  ensure(!owner, 'Usa una base nueva en modo real, separada de la demo.');
  const count = await prisma.user.count();
  ensure(Boolean(env.BOOTSTRAP_ADMIN_UID) || count > 0, 'Define BOOTSTRAP_ADMIN_UID para la primera instalación.');
  if (env.BOOTSTRAP_ADMIN_UID && count === 0) {
    await prisma.branch.create({ data: { id: 'principal', name: 'Sede principal' } });
    await prisma.user.create({
      data: {
        id: env.BOOTSTRAP_ADMIN_UID,
        name: 'Administrador inicial',
        email: '',
        role: 'superadmin',
        branches: ['principal'],
        active: true,
      },
    });
  }
}

import type { User } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import type { AuthUser, Role } from '../../shared/types.js';
import { ROLES } from '../../shared/types.js';
import { asStringArray } from '../../shared/serialize.js';

export function toAuthUser(user: User): AuthUser {
  const role = ROLES.includes(user.role as Role) ? (user.role as Role) : 'cajero';
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? '',
    role,
    branches: asStringArray(user.branches),
    active: user.active,
  };
}

export async function findUserById(db: DbClient, id: string): Promise<AuthUser | null> {
  const user = await db.user.findUnique({ where: { id } });
  return user ? toAuthUser(user) : null;
}

import { prisma, type DbClient } from '../config/database.js';

export async function withWrite<T>(fn: (db: DbClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => fn(tx));
}

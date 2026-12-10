import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Creates a Prisma client backed by the `pg` driver adapter (required in Prisma 7).
 * Comparable to configuring a DataSource + EntityManagerFactory in Spring:
 * create ONE instance per process and share it — it owns a connection pool.
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
}

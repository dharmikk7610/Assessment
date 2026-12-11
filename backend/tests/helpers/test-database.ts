import 'dotenv/config';
import type { PrismaClient } from '../../src/generated/prisma/client';

/**
 * Returns the test database URL and refuses to continue unless it clearly points
 * at a test database. This guard prevents integration tests from ever truncating
 * development or production data by mistake.
 */
export function getTestDatabaseUrl(): string {
  const url = process.env['TEST_DATABASE_URL'];
  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set. Add it to backend/.env (see .env.example).');
  }

  const databaseName = new URL(url).pathname.replace('/', '');
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Refusing to run integration tests against "${databaseName}": name must end with "_test".`,
    );
  }

  return url;
}

/** Deletes all rows (children first via CASCADE) so every test starts from a clean state. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, bookings, events, users RESTART IDENTITY CASCADE',
  );
}

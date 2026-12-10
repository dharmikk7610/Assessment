/**
 * Entry point for `npm run db:seed` (prisma db seed). All logic lives in
 * src/seed/seed-admin.ts, which is covered by integration tests; this file only wires
 * configuration and the database connection together.
 */
import 'dotenv/config';
import { createPrismaClient } from '../src/config/database';
import { loadEnv } from '../src/config/env';
import { seedAdmin } from '../src/seed/seed-admin';

async function main(): Promise<void> {
  const env = loadEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);

  try {
    const result = await seedAdmin(prisma, process.env, env.BCRYPT_SALT_ROUNDS);
    const message =
      result.status === 'created'
        ? `Admin account created: ${result.email}`
        : `Admin account already exists: ${result.email} (unchanged)`;
    process.stdout.write(`${message}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Seed failed: ${reason}\n`);
  process.exitCode = 1;
});

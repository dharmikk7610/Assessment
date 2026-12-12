import 'dotenv/config';
import { createPrismaClient } from '../config/database';
import { loadEnv } from '../config/env';
import { seedAdmin } from './seed-admin';

async function main(): Promise<void> {
  if (!process.env['ADMIN_EMAIL'] || !process.env['ADMIN_PASSWORD']) {
    process.stdout.write('ADMIN_EMAIL/ADMIN_PASSWORD not set; skipping admin seed.\n');
    return;
  }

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

// Prisma 7 configuration (replaces the `url` in schema.prisma used by older versions).
// dotenv/config loads backend/.env but never overrides variables that are already set,
// so the test setup can point DATABASE_URL at the test database.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

function getMigrationUrl(): string | undefined {
  if (process.env['DIRECT_URL']) {
    return process.env['DIRECT_URL'];
  }
  const url = process.env['DATABASE_URL'];
  if (!url) {
    return undefined;
  }
  // Neon PgBouncer pooler endpoints do not retain session advisory locks across transactions;
  // automatically use the direct endpoint for Prisma migrations unless DIRECT_URL is provided.
  return url.replace('-pooler.', '.');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: getMigrationUrl(),
  },
});

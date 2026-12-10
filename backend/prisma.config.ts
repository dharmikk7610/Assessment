// Prisma 7 configuration (replaces the `url` in schema.prisma used by older versions).
// dotenv/config loads backend/.env but never overrides variables that are already set,
// so the test setup can point DATABASE_URL at the test database.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});

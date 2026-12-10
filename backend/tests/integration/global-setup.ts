import { execSync } from 'node:child_process';
import { getTestDatabaseUrl } from '../helpers/test-database';

/**
 * Runs once before the integration test project (like a JUnit @BeforeAll for the whole suite).
 * Applies all committed migrations to the test database so its schema always matches the code.
 */
export default function globalSetup(): void {
  const testDatabaseUrl = getTestDatabaseUrl();

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}

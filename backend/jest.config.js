/**
 * Two Jest "projects" (think: two Maven Surefire/Failsafe executions):
 *  - unit:        fast, no database, can run in parallel
 *  - integration: real PostgreSQL test database, run serially (--runInBand)
 *
 * @type {import('jest').Config}
 */
const tsJestTransform = {
  '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
};

module.exports = {
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/generated/**'],
  coverageDirectory: 'coverage',
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
      transform: tsJestTransform,
      clearMocks: true,
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
      transform: tsJestTransform,
      globalSetup: '<rootDir>/tests/integration/global-setup.ts',
      clearMocks: true,
    },
  ],
};

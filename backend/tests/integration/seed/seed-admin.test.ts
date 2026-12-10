import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { seedAdmin } from '../../../src/seed/seed-admin';
import { verifyPassword } from '../../../src/utils/password';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const TEST_ROUNDS = 4;

const validConfig = {
  ADMIN_NAME: 'System Admin',
  ADMIN_EMAIL: 'Admin@Example.com',
  ADMIN_PASSWORD: 'Str0ng!AdminPass',
};

describe('seedAdmin', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates an ADMIN user with a normalised email and a hashed password', async () => {
    const result = await seedAdmin(prisma, validConfig, TEST_ROUNDS);

    expect(result).toEqual({ status: 'created', email: 'admin@example.com' });
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(admin.role).toBe('ADMIN');
    expect(admin.name).toBe('System Admin');
    expect(admin.password).not.toBe(validConfig.ADMIN_PASSWORD);
    await expect(verifyPassword(validConfig.ADMIN_PASSWORD, admin.password)).resolves.toBe(true);
  });

  it('is idempotent: a second run changes nothing', async () => {
    await seedAdmin(prisma, validConfig, TEST_ROUNDS);
    const before = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });

    const result = await seedAdmin(
      prisma,
      { ...validConfig, ADMIN_PASSWORD: 'Different!Pass99' },
      TEST_ROUNDS,
    );

    expect(result).toEqual({ status: 'already-exists', email: 'admin@example.com' });
    const after = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(after.password).toBe(before.password);
    expect(await prisma.user.count()).toBe(1);
  });

  it('refuses to promote an existing non-admin account with the same email', async () => {
    await prisma.user.create({
      data: { name: 'Squatter', email: 'admin@example.com', password: 'attacker-hash' },
    });

    await expect(seedAdmin(prisma, validConfig, TEST_ROUNDS)).rejects.toThrow(
      /already registered as a non-admin/,
    );

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(user.role).toBe('USER');
    expect(user.password).toBe('attacker-hash');
  });

  it.each([
    ['missing ADMIN_EMAIL', { ...validConfig, ADMIN_EMAIL: undefined }, /ADMIN_EMAIL/],
    ['invalid ADMIN_EMAIL', { ...validConfig, ADMIN_EMAIL: 'not-an-email' }, /ADMIN_EMAIL/],
    ['password shorter than 12', { ...validConfig, ADMIN_PASSWORD: 'Sh0rt!pw' }, /ADMIN_PASSWORD/],
    [
      'password without a digit',
      { ...validConfig, ADMIN_PASSWORD: 'NoDigits!Here' },
      /ADMIN_PASSWORD/,
    ],
    [
      'password without a symbol',
      { ...validConfig, ADMIN_PASSWORD: 'NoSymbol1Here' },
      /ADMIN_PASSWORD/,
    ],
    ['missing ADMIN_NAME', { ...validConfig, ADMIN_NAME: '' }, /ADMIN_NAME/],
  ])('rejects %s without writing to the database', async (_case, config, expectedError) => {
    await expect(seedAdmin(prisma, config, TEST_ROUNDS)).rejects.toThrow(expectedError);

    expect(await prisma.user.count()).toBe(0);
  });
});

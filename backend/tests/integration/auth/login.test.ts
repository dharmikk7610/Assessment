import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { seedAdmin } from '../../../src/seed/seed-admin';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';
import { buildTestApp } from '../../helpers/test-app';

const user = { name: 'Asha Patel', email: 'asha@example.com', password: 'secret123' };

describe('POST /api/auth/login', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await request(built.app).post('/api/auth/register').send(user);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns 200 with a valid JWT and the public user', async () => {
    const response = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'Asha@Example.com', password: 'secret123' });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ email: 'asha@example.com', role: 'USER' });
    expect(response.body.user).not.toHaveProperty('password');
    expect(built.tokens.verify(response.body.token)).toEqual({
      id: response.body.user.id,
      role: 'USER',
    });
  });

  it('issues an ADMIN token for the seeded administrator', async () => {
    await seedAdmin(
      prisma,
      { ADMIN_NAME: 'Admin', ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'Str0ng!AdminPass' },
      4,
    );

    const response = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'Str0ng!AdminPass' });

    expect(response.status).toBe(200);
    expect(built.tokens.verify(response.body.token).role).toBe('ADMIN');
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
    const response = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: 'wrong-pass1' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
  });

  it('returns an identical 401 for an unknown email (no account enumeration)', async () => {
    const response = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'secret123' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
  });

  it('returns 400 when the password is missing', async () => {
    const response = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rate-limits repeated login attempts with 429', async () => {
    const limited = buildTestApp(prisma, { authRateLimit: { windowMs: 60_000, limit: 3 } }).app;
    const attempt = () =>
      request(limited)
        .post('/api/auth/login')
        .send({ email: 'asha@example.com', password: 'wrong-pass1' });

    for (let i = 0; i < 3; i += 1) {
      expect((await attempt()).status).toBe(401);
    }
    const blocked = await attempt();

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

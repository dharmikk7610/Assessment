import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';
import { buildTestApp } from '../../helpers/test-app';

const validBody = { name: 'Asha Patel', email: 'asha@example.com', password: 'secret123' };

describe('POST /api/auth/register', () => {
  let prisma: PrismaClient;
  let app: ReturnType<typeof buildTestApp>['app'];

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    app = buildTestApp(prisma).app;
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('registers a new user and returns 201 without the password', async () => {
    const response = await request(app).post('/api/auth/register').send(validBody);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Asha Patel',
        email: 'asha@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      },
    });
  });

  it('persists a bcrypt hash, never the plain password', async () => {
    await request(app).post('/api/auth/register').send(validBody);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'asha@example.com' } });
    expect(stored.password).not.toBe('secret123');
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });

  it('ignores a client-supplied role and always creates a USER', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, role: 'ADMIN' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('USER');
  });

  it('returns 409 EMAIL_TAKEN for a duplicate email, ignoring letter case', async () => {
    await request(app).post('/api/auth/register').send(validBody);

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, email: 'ASHA@example.com' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });

  it('returns 400 with field details for an invalid email and creates nothing', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, email: 'not-an-email' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([{ field: 'email', message: expect.any(String) }]);
    expect(await prisma.user.count()).toBe(0);
  });

  it('returns 400 for a weak password', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe('password');
  });

  it('returns 400 INVALID_JSON for a malformed JSON body', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "broken"');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});

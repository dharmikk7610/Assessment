import request from 'supertest';
import { createPrismaClient } from '../../src/config/database';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { getTestDatabaseUrl } from '../helpers/test-database';
import { buildTestApp } from '../helpers/test-app';

describe('Express application', () => {
  let prisma: PrismaClient;
  let app: ReturnType<typeof buildTestApp>['app'];

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    app = buildTestApp(prisma).app;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('sends security headers and hides the X-Powered-By header', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows CORS only for the configured frontend origin', async () => {
    const allowed = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    const denied = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('reports application and database health on GET /health', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 degraded when the database health check fails', async () => {
    const degradedApp = buildTestApp(prisma, {
      checkDatabase: async () => false,
    }).app;

    const response = await request(degradedApp).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded', database: 'down' });
  });
});

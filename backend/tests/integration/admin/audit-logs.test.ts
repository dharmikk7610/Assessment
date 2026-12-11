import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, validEventBody } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

describe('Audit logging and GET /api/admin/activity-logs', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let adminAuth: string;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    adminAuth = (await createUserWithToken(prisma, built.tokens, 'ADMIN')).authHeader;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('records auth, event, seat, and booking lifecycle events without exposing secrets', async () => {
    const reg = await request(built.app)
      .post('/api/auth/register')
      .send({ name: 'Asha', email: 'asha@example.com', password: 'Password123' })
      .expect(201);
    const ashaId = reg.body.user.id as string;

    await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: 'WrongPassword1' })
      .expect(401);

    const login = await request(built.app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: 'Password123' })
      .expect(200);
    const ashaAuth = `Bearer ${login.body.token as string}`;

    const createdEvent = await request(built.app)
      .post('/api/events')
      .set('Authorization', adminAuth)
      .send(validEventBody)
      .expect(201);
    const eventId = createdEvent.body.event.id as string;

    await request(built.app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', adminAuth)
      .send({ name: 'Rock Night Updated' })
      .expect(200);

    await request(built.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', adminAuth)
      .send({ seats: 10 })
      .expect(200);

    const booked = await request(built.app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', ashaAuth)
      .send({ tickets: 2 })
      .expect(201);

    await request(built.app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set('Authorization', ashaAuth)
      .expect(200);

    const deletable = await request(built.app)
      .post('/api/events')
      .set('Authorization', adminAuth)
      .send({ ...validEventBody, eventCode: 'DEL-01' })
      .expect(201);
    await request(built.app)
      .delete(`/api/events/${deletable.body.event.id}`)
      .set('Authorization', adminAuth)
      .expect(204);

    const logsRes = await request(built.app)
      .get('/api/admin/activity-logs?limit=50')
      .set('Authorization', adminAuth);

    expect(logsRes.status).toBe(200);
    const actions = logsRes.body.data.map((entry: { action: string }) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'USER_REGISTERED',
        'LOGIN_FAILED',
        'LOGIN_SUCCESS',
        'EVENT_CREATED',
        'EVENT_UPDATED',
        'SEATS_ADDED',
        'BOOKING_CREATED',
        'BOOKING_CANCELLED',
        'EVENT_DELETED',
      ]),
    );

    const serialized = JSON.stringify(logsRes.body.data);
    expect(serialized).not.toContain('Password123');
    expect(serialized).not.toContain('WrongPassword1');
    expect(serialized).not.toContain(login.body.token);

    const filtered = await request(built.app)
      .get(`/api/admin/activity-logs?action=BOOKING_CREATED&actorId=${ashaId}&entityType=BOOKING`)
      .set('Authorization', adminAuth);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].entityId).toBe(booked.body.booking.id);
  });
});

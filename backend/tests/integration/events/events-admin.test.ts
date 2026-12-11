import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent, validEventBody } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('Event management API', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let adminAuth: string;
  let userAuth: string;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    adminAuth = (await createUserWithToken(prisma, built.tokens, 'ADMIN')).authHeader;
    userAuth = (await createUserWithToken(prisma, built.tokens, 'USER')).authHeader;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /api/events', () => {
    it('lets an admin create an event (201) with all seats available', async () => {
      const response = await request(built.app)
        .post('/api/events')
        .set('Authorization', adminAuth)
        .send(validEventBody);

      expect(response.status).toBe(201);
      expect(response.body.event).toMatchObject({
        id: expect.any(String),
        eventCode: 'EVT-001',
        ticketPrice: '499.99',
        totalSeats: 100,
        availableSeats: 100,
        eventDateTime: '2030-06-01T18:00:00.000Z',
      });
    });

    it('returns 401 without a token', async () => {
      const response = await request(built.app).post('/api/events').send(validEventBody);

      expect(response.status).toBe(401);
      expect(await prisma.event.count()).toBe(0);
    });

    it('returns 403 for a normal user', async () => {
      const response = await request(built.app)
        .post('/api/events')
        .set('Authorization', userAuth)
        .send(validEventBody);

      expect(response.status).toBe(403);
      expect(await prisma.event.count()).toBe(0);
    });

    it('returns 409 DUPLICATE_EVENT_CODE for an existing code, ignoring case', async () => {
      await request(built.app)
        .post('/api/events')
        .set('Authorization', adminAuth)
        .send(validEventBody);

      const response = await request(built.app)
        .post('/api/events')
        .set('Authorization', adminAuth)
        .send({ ...validEventBody, eventCode: 'evt-001' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('DUPLICATE_EVENT_CODE');
    });

    it('returns 400 with details for invalid input', async () => {
      const response = await request(built.app)
        .post('/api/events')
        .set('Authorization', adminAuth)
        .send({ ...validEventBody, totalSeats: 0 });

      expect(response.status).toBe(400);
      expect(response.body.error.details[0].field).toBe('totalSeats');
    });

    it('returns 400 for an event in the past', async () => {
      const response = await request(built.app)
        .post('/api/events')
        .set('Authorization', adminAuth)
        .send({ ...validEventBody, eventDateTime: '2020-01-01T00:00:00Z' });

      expect(response.status).toBe(400);
      expect(response.body.error.details[0].field).toBe('eventDateTime');
    });
  });

  describe('GET /api/events/:id', () => {
    it('is public and returns the event', async () => {
      const event = await insertEvent(prisma);

      const response = await request(built.app).get(`/api/events/${event.id}`);

      expect(response.status).toBe(200);
      expect(response.body.event).toMatchObject({ id: event.id, ticketPrice: '499.99' });
    });

    it('returns 404 EVENT_NOT_FOUND for an unknown id', async () => {
      const response = await request(built.app).get(`/api/events/${UNKNOWN_ID}`);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    });

    it('returns 400 for a malformed id', async () => {
      const response = await request(built.app).get('/api/events/not-a-uuid');

      expect(response.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id', () => {
    it('lets an admin update fields without touching seats', async () => {
      const event = await insertEvent(prisma, { totalSeats: 50 });

      const response = await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', adminAuth)
        .send({ name: 'Jazz Night', ticketPrice: 250 });

      expect(response.status).toBe(200);
      expect(response.body.event).toMatchObject({
        name: 'Jazz Night',
        ticketPrice: '250.00',
        totalSeats: 50,
        availableSeats: 50,
      });
    });

    it('returns 409 when changing to another event’s code', async () => {
      await insertEvent(prisma, { eventCode: 'EVT-TAKEN' });
      const event = await insertEvent(prisma, { eventCode: 'EVT-MINE' });

      const response = await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', adminAuth)
        .send({ eventCode: 'evt-taken' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('DUPLICATE_EVENT_CODE');
    });

    it('returns 400 when trying to change seats through PUT', async () => {
      const event = await insertEvent(prisma);

      const response = await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', adminAuth)
        .send({ totalSeats: 500 });

      expect(response.status).toBe(400);
      expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).totalSeats).toBe(
        100,
      );
    });

    it('returns 404 for an unknown event', async () => {
      const response = await request(built.app)
        .put(`/api/events/${UNKNOWN_ID}`)
        .set('Authorization', adminAuth)
        .send({ name: 'X' });

      expect(response.status).toBe(404);
    });

    it('returns 403 for a normal user', async () => {
      const event = await insertEvent(prisma);

      const response = await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', userAuth)
        .send({ name: 'Hacked' });

      expect(response.status).toBe(403);
      expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).name).toBe(
        'Rock Night',
      );
    });

    it('returns 409 EVENT_STARTED when updating an event that has already started', async () => {
      const event = await insertEvent(prisma, {
        eventDateTime: new Date(Date.now() - 60_000),
      });

      const response = await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', adminAuth)
        .send({ name: 'Renamed Too Late' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_STARTED');
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('lets an admin delete an event without bookings (204)', async () => {
      const event = await insertEvent(prisma);

      const response = await request(built.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', adminAuth);

      expect(response.status).toBe(204);
      expect(await prisma.event.count()).toBe(0);
    });

    it('returns 409 EVENT_HAS_BOOKINGS when bookings exist', async () => {
      const event = await insertEvent(prisma);
      const { user } = await createUserWithToken(prisma, built.tokens);
      await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          tickets: 1,
          unitPrice: '499.99',
          totalPrice: '499.99',
        },
      });

      const response = await request(built.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', adminAuth);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_HAS_BOOKINGS');
      expect(await prisma.event.count()).toBe(1);
    });

    it('returns 404 for an unknown event', async () => {
      const response = await request(built.app)
        .delete(`/api/events/${UNKNOWN_ID}`)
        .set('Authorization', adminAuth);

      expect(response.status).toBe(404);
    });

    it('returns 401 without a token and 403 for a normal user', async () => {
      const event = await insertEvent(prisma);

      const anonymous = await request(built.app).delete(`/api/events/${event.id}`);
      const user = await request(built.app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', userAuth);

      expect(anonymous.status).toBe(401);
      expect(user.status).toBe(403);
      expect(await prisma.event.count()).toBe(1);
    });

    it('handles concurrent event deletion and ticket booking without a 500 error', async () => {
      for (let round = 0; round < 5; round += 1) {
        const event = await insertEvent(prisma, { totalSeats: 10 });

        const [delRes, bookRes] = await Promise.all([
          request(built.app).delete(`/api/events/${event.id}`).set('Authorization', adminAuth),
          request(built.app)
            .post(`/api/events/${event.id}/book`)
            .set('Authorization', userAuth)
            .send({ tickets: 1 }),
        ]);

        expect(delRes.status).toBeLessThan(500);
        expect(bookRes.status).toBeLessThan(500);
        if (bookRes.status === 201) {
          expect(delRes.status).toBe(409);
          expect(await prisma.event.count({ where: { id: event.id } })).toBe(1);
        } else {
          expect(delRes.status).toBe(204);
          expect(bookRes.status).toBe(404);
        }
      }
    });
  });
});

import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('POST /api/events/:id/book', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let userAuth: string;
  let userId: string;

  const book = (eventId: string, body: unknown, auth: string | null = userAuth) => {
    const req = request(built.app).post(`/api/events/${eventId}/book`);
    return (auth ? req.set('Authorization', auth) : req).send(body as object);
  };

  const seatsOf = async (eventId: string) =>
    (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const created = await createUserWithToken(prisma, built.tokens, 'USER');
    userAuth = created.authHeader;
    userId = created.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('successful booking', () => {
    it('returns 201 with a complete booking record and decrements available seats', async () => {
      const event = await insertEvent(prisma, { ticketPrice: '499.99', totalSeats: 10 });

      const response = await book(event.id, { tickets: 3 });

      expect(response.status).toBe(201);
      expect(response.body.booking).toEqual({
        id: expect.any(String),
        userId,
        eventId: event.id,
        tickets: 3,
        unitPrice: '499.99',
        totalPrice: '1499.97',
        bookingDateTime: expect.any(String),
        status: 'CONFIRMED',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        event: {
          id: event.id,
          eventCode: event.eventCode,
          name: event.name,
          venue: event.venue,
          eventDateTime: event.eventDateTime.toISOString(),
        },
      });
      expect(await seatsOf(event.id)).toBe(7);
    });

    it('persists the booking in the database', async () => {
      const event = await insertEvent(prisma);

      const response = await book(event.id, { tickets: 2 });

      const stored = await prisma.booking.findUniqueOrThrow({
        where: { id: response.body.booking.id },
      });
      expect(stored).toMatchObject({ userId, eventId: event.id, tickets: 2, status: 'CONFIRMED' });
      expect(stored.totalPrice.toFixed(2)).toBe('999.98');
    });

    it('keeps the booked price when the admin later changes the event price (price snapshot)', async () => {
      const event = await insertEvent(prisma, { ticketPrice: '100.00' });
      const adminAuth = (await createUserWithToken(prisma, built.tokens, 'ADMIN')).authHeader;
      const booked = await book(event.id, { tickets: 2 });

      await request(built.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', adminAuth)
        .send({ ticketPrice: 999 })
        .expect(200);

      const stored = await prisma.booking.findUniqueOrThrow({
        where: { id: booked.body.booking.id },
      });
      expect(stored.unitPrice.toFixed(2)).toBe('100.00');
      expect(stored.totalPrice.toFixed(2)).toBe('200.00');
    });

    it('allows booking exactly the remaining seats, after which the event is sold out', async () => {
      const event = await insertEvent(prisma, { totalSeats: 5 });

      expect((await book(event.id, { tickets: 5 })).status).toBe(201);
      expect(await seatsOf(event.id)).toBe(0);

      const next = await book(event.id, { tickets: 1 });
      expect(next.status).toBe(409);
      expect(next.body.error.code).toBe('INSUFFICIENT_SEATS');
    });

    it('allows the same user to book the same event more than once', async () => {
      const event = await insertEvent(prisma, { totalSeats: 10 });

      await book(event.id, { tickets: 2 }).expect(201);
      await book(event.id, { tickets: 3 }).expect(201);

      expect(await seatsOf(event.id)).toBe(5);
    });
  });

  describe('rejected bookings never change seats or create records', () => {
    it('returns 409 INSUFFICIENT_SEATS when requesting more than available', async () => {
      const event = await insertEvent(prisma, { totalSeats: 3 });

      const response = await book(event.id, { tickets: 4 });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'INSUFFICIENT_SEATS',
        message: 'Only 3 seat(s) available',
      });
      expect(await seatsOf(event.id)).toBe(3);
      expect(await prisma.booking.count()).toBe(0);
    });

    it.each([
      ['zero tickets', { tickets: 0 }],
      ['negative tickets', { tickets: -2 }],
      ['fractional tickets', { tickets: 1.5 }],
      ['tickets as a string', { tickets: '2' }],
      ['a missing tickets field', {}],
    ])('returns 400 for %s', async (_case, body) => {
      const event = await insertEvent(prisma, { totalSeats: 10 });

      const response = await book(event.id, body);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await seatsOf(event.id)).toBe(10);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('returns 409 EVENT_STARTED for an event that has already started', async () => {
      const event = await insertEvent(prisma, {
        eventDateTime: new Date(Date.now() - 60_000),
        totalSeats: 10,
      });

      const response = await book(event.id, { tickets: 1 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_STARTED');
      expect(await seatsOf(event.id)).toBe(10);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('returns 404 EVENT_NOT_FOUND for an unknown event', async () => {
      const response = await book(UNKNOWN_ID, { tickets: 1 });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    });

    it('returns 400 for a malformed event id', async () => {
      expect((await book('not-a-uuid', { tickets: 1 })).status).toBe(400);
    });

    it('returns 401 USER_NOT_FOUND and rolls back seats if the user no longer exists', async () => {
      const event = await insertEvent(prisma, { totalSeats: 10 });
      const ghost = await createUserWithToken(prisma, built.tokens);
      // The token stays valid, but the booking insert will now violate the user foreign key —
      // a failure that happens AFTER the seats were claimed inside the transaction.
      await prisma.user.delete({ where: { id: ghost.user.id } });

      const response = await book(event.id, { tickets: 3 }, ghost.authHeader);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('USER_NOT_FOUND');
      expect(await seatsOf(event.id)).toBe(10);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rate-limits excessive booking requests with 429', async () => {
      const limited = buildTestApp(prisma, {
        bookingRateLimit: { windowMs: 60_000, limit: 2 },
      }).app;
      const event = await insertEvent(prisma, { totalSeats: 20 });

      for (let i = 0; i < 2; i += 1) {
        const ok = await request(limited)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', userAuth)
          .send({ tickets: 1 });
        expect(ok.status).toBe(201);
      }

      const blocked = await request(limited)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', userAuth)
        .send({ tickets: 1 });
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    });

    it('returns 401 without a token', async () => {
      const event = await insertEvent(prisma, { totalSeats: 10 });

      const response = await book(event.id, { tickets: 1 }, null);

      expect(response.status).toBe(401);
      expect(await seatsOf(event.id)).toBe(10);
    });
  });
});

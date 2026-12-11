import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('POST /api/events/:id/add-seats', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let adminAuth: string;
  let userAuth: string;

  const addSeats = (eventId: string, body: unknown, auth: string | null = adminAuth) => {
    const req = request(built.app).post(`/api/events/${eventId}/add-seats`);
    return (auth ? req.set('Authorization', auth) : req).send(body as object);
  };

  const seatsOf = async (eventId: string) => {
    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    return { totalSeats: event.totalSeats, availableSeats: event.availableSeats };
  };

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

  it('adds seats to both total and available counts, keeping sold seats sold', async () => {
    const event = await insertEvent(prisma, { totalSeats: 10 });
    await request(built.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 3 })
      .expect(201);

    const response = await addSeats(event.id, { seats: 5 });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ id: event.id, totalSeats: 15, availableSeats: 12 });
    expect(await seatsOf(event.id)).toEqual({ totalSeats: 15, availableSeats: 12 });
  });

  it('re-opens a sold-out event for booking', async () => {
    const event = await insertEvent(prisma, { totalSeats: 2, availableSeats: 0 });

    await addSeats(event.id, { seats: 1 }).expect(200);

    await request(built.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 1 })
      .expect(201);
  });

  it.each([
    ['zero', { seats: 0 }],
    ['negative', { seats: -3 }],
    ['fractional', { seats: 1.5 }],
    ['string', { seats: '5' }],
    ['missing', {}],
  ])('returns 400 for %s seats and changes nothing', async (_case, body) => {
    const event = await insertEvent(prisma, { totalSeats: 10 });

    const response = await addSeats(event.id, body);

    expect(response.status).toBe(400);
    expect(await seatsOf(event.id)).toEqual({ totalSeats: 10, availableSeats: 10 });
  });

  it('returns 401 without a token and 403 for a normal user', async () => {
    const event = await insertEvent(prisma, { totalSeats: 10 });

    expect((await addSeats(event.id, { seats: 5 }, null)).status).toBe(401);
    expect((await addSeats(event.id, { seats: 5 }, userAuth)).status).toBe(403);
    expect(await seatsOf(event.id)).toEqual({ totalSeats: 10, availableSeats: 10 });
  });

  it('returns 404 for an unknown event', async () => {
    const response = await addSeats(UNKNOWN_ID, { seats: 5 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('returns 409 SEAT_LIMIT_EXCEEDED beyond 1,000,000 total seats', async () => {
    const event = await insertEvent(prisma, { totalSeats: 1_000_000 });

    const response = await addSeats(event.id, { seats: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SEAT_LIMIT_EXCEEDED');
  });

  it('returns 409 EVENT_STARTED when adding seats to an event that has already started', async () => {
    const event = await insertEvent(prisma, {
      eventDateTime: new Date(Date.now() - 60_000),
      totalSeats: 10,
    });

    const response = await addSeats(event.id, { seats: 5 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seatsOf(event.id)).toEqual({ totalSeats: 10, availableSeats: 10 });
  });

  it('applies concurrent seat additions without losing any', async () => {
    const event = await insertEvent(prisma, { totalSeats: 10 });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => addSeats(event.id, { seats: 5 })),
    );

    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(await seatsOf(event.id)).toEqual({ totalSeats: 60, availableSeats: 60 });
  });

  it('stays consistent when seats are added while bookings are being made', async () => {
    const event = await insertEvent(prisma, { totalSeats: 5 });
    const buyers = await Promise.all(
      Array.from({ length: 10 }, () => createUserWithToken(prisma, built.tokens)),
    );

    await Promise.all([
      ...buyers.map((buyer) =>
        request(built.app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', buyer.authHeader)
          .send({ tickets: 1 }),
      ),
      addSeats(event.id, { seats: 3 }),
      addSeats(event.id, { seats: 2 }),
    ]);

    const { totalSeats, availableSeats } = await seatsOf(event.id);
    const sold = await prisma.booking.aggregate({
      where: { eventId: event.id, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    expect(totalSeats).toBe(10);
    expect(availableSeats).toBeGreaterThanOrEqual(0);
    expect((sold._sum.tickets ?? 0) + availableSeats).toBe(totalSeats);
  });
});

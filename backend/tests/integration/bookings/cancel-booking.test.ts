import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('POST /api/bookings/:id/cancel', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let owner: Awaited<ReturnType<typeof createUserWithToken>>;

  const cancel = (bookingId: string, auth: string | null = owner.authHeader) => {
    const req = request(built.app).post(`/api/bookings/${bookingId}/cancel`);
    return auth ? req.set('Authorization', auth) : req;
  };

  const seatsOf = async (eventId: string) =>
    (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats;

  /** Books through the API so seats are decremented exactly as in production. */
  async function bookViaApi(tickets: number, totalSeats = 10) {
    const event = await insertEvent(prisma, { totalSeats });
    const response = await request(built.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', owner.authHeader)
      .send({ tickets })
      .expect(201);
    return { event, bookingId: response.body.booking.id as string };
  }

  /** A booking for an event that has already started (cannot be made through the API). */
  async function insertBookingForStartedEvent(tickets: number) {
    const event = await insertEvent(prisma, {
      eventDateTime: new Date(Date.now() - 60_000),
      totalSeats: 10,
      availableSeats: 10 - tickets,
    });
    const booking = await prisma.booking.create({
      data: {
        userId: owner.user.id,
        eventId: event.id,
        tickets,
        unitPrice: '499.99',
        totalPrice: '1499.97',
      },
    });
    return { event, bookingId: booking.id };
  }

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    owner = await createUserWithToken(prisma, built.tokens);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('lets the owner cancel and restores exactly the booked seats', async () => {
    const { event, bookingId } = await bookViaApi(3);
    expect(await seatsOf(event.id)).toBe(7);

    const response = await cancel(bookingId);

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      id: bookingId,
      status: 'CANCELLED',
      tickets: 3,
      event: { id: event.id },
    });
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('makes the released seats bookable again', async () => {
    const { event, bookingId } = await bookViaApi(5, 5);
    await cancel(bookingId).expect(200);

    const other = await createUserWithToken(prisma, built.tokens);
    const rebook = await request(built.app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', other.authHeader)
      .send({ tickets: 5 });

    expect(rebook.status).toBe(201);
  });

  it('returns 403 NOT_BOOKING_OWNER when another user tries to cancel', async () => {
    const { event, bookingId } = await bookViaApi(3);
    const intruder = await createUserWithToken(prisma, built.tokens);

    const response = await cancel(bookingId, intruder.authHeader);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_BOOKING_OWNER');
    expect(await seatsOf(event.id)).toBe(7);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe(
      'CONFIRMED',
    );
  });

  it('does not let an admin cancel someone else’s booking', async () => {
    const { bookingId } = await bookViaApi(3);
    const admin = await createUserWithToken(prisma, built.tokens, 'ADMIN');

    expect((await cancel(bookingId, admin.authHeader)).status).toBe(403);
  });

  it('returns 409 EVENT_STARTED once the event has started, leaving seats unchanged', async () => {
    const { event, bookingId } = await insertBookingForStartedEvent(3);

    const response = await cancel(bookingId);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seatsOf(event.id)).toBe(7);
  });

  it('returns 409 ALREADY_CANCELLED on a second cancellation and restores seats only once', async () => {
    const { event, bookingId } = await bookViaApi(3);
    await cancel(bookingId).expect(200);

    const second = await cancel(bookingId);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_CANCELLED');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('restores seats exactly once when the same booking is cancelled concurrently', async () => {
    for (let round = 0; round < 5; round += 1) {
      const { event, bookingId } = await bookViaApi(3);

      const responses = await Promise.all(Array.from({ length: 5 }, () => cancel(bookingId)));

      expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(4);
      expect(await seatsOf(event.id)).toBe(10);
    }
  });

  it('returns 404 BOOKING_NOT_FOUND for an unknown booking', async () => {
    const response = await cancel(UNKNOWN_ID);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('returns 400 for a malformed booking id', async () => {
    expect((await cancel('abc')).status).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const { bookingId } = await bookViaApi(1);

    expect((await cancel(bookingId, null)).status).toBe(401);
  });
});

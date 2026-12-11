import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

describe('GET /api/bookings/me', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let me: Awaited<ReturnType<typeof createUserWithToken>>;
  let someoneElse: Awaited<ReturnType<typeof createUserWithToken>>;

  const myBookings = (query = '', auth: string | null = me.authHeader) => {
    const req = request(built.app).get(`/api/bookings/me${query}`);
    return auth ? req.set('Authorization', auth) : req;
  };

  const book = (auth: string, eventId: string, tickets: number) =>
    request(built.app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', auth)
      .send({ tickets })
      .expect(201);

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    me = await createUserWithToken(prisma, built.tokens);
    someoneElse = await createUserWithToken(prisma, built.tokens);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns only the caller’s bookings, newest first, with event details', async () => {
    const rock = await insertEvent(prisma, { name: 'Rock Night' });
    const jazz = await insertEvent(prisma, { name: 'Jazz Evening' });
    await book(me.authHeader, rock.id, 1);
    await book(someoneElse.authHeader, rock.id, 4);
    await book(me.authHeader, jazz.id, 2);

    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body.data.map((b: { event: { name: string } }) => b.event.name)).toEqual([
      'Jazz Evening',
      'Rock Night',
    ]);
    expect(response.body.data.every((b: { userId: string }) => b.userId === me.user.id)).toBe(true);
    expect(response.body.data[0]).toMatchObject({
      tickets: 2,
      status: 'CONFIRMED',
      totalPrice: '999.98',
      event: { id: jazz.id, name: 'Jazz Evening', venue: jazz.venue },
    });
    expect(response.body.pagination).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
  });

  it('includes cancelled bookings with their status', async () => {
    const event = await insertEvent(prisma);
    const booked = await book(me.authHeader, event.id, 1);
    await request(built.app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set('Authorization', me.authHeader)
      .expect(200);

    const response = await myBookings();

    expect(response.body.data[0].status).toBe('CANCELLED');
  });

  it('paginates', async () => {
    const event = await insertEvent(prisma, { totalSeats: 50 });
    for (let i = 0; i < 3; i += 1) {
      await book(me.authHeader, event.id, 1);
    }

    const response = await myBookings('?page=2&limit=2');

    expect(response.body.data).toHaveLength(1);
    expect(response.body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('returns an empty list for a user with no bookings', async () => {
    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  it('returns 401 without a token', async () => {
    expect((await myBookings('', null)).status).toBe(401);
  });

  it('returns 400 for invalid pagination', async () => {
    expect((await myBookings('?limit=0')).status).toBe(400);
  });
});

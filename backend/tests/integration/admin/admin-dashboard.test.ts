import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

describe('GET /api/admin/dashboard/stats', () => {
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

  it('rejects unauthenticated (401) and non-admin (403) callers', async () => {
    expect((await request(built.app).get('/api/admin/dashboard/stats')).status).toBe(401);
    expect(
      (await request(built.app).get('/api/admin/dashboard/stats').set('Authorization', userAuth))
        .status,
    ).toBe(403);
  });

  it('computes real database statistics and uses booking price snapshots for revenue', async () => {
    const buyer = await createUserWithToken(prisma, built.tokens, 'USER');
    const upcoming = await insertEvent(prisma, {
      eventCode: 'UP-01',
      name: 'Upcoming Concert',
      ticketPrice: '100.00',
      totalSeats: 50,
      availableSeats: 50,
      eventDateTime: new Date('2030-06-01T18:00:00Z'),
    });
    await insertEvent(prisma, {
      eventCode: 'PAST-01',
      name: 'Past Show',
      ticketPrice: '200.00',
      totalSeats: 20,
      availableSeats: 10,
      eventDateTime: new Date('2020-01-01T18:00:00Z'),
    });

    // Book 3 tickets at $100.00 ($300.00) and 2 tickets then cancel
    const b1 = await request(built.app)
      .post(`/api/events/${upcoming.id}/book`)
      .set('Authorization', buyer.authHeader)
      .send({ tickets: 3 })
      .expect(201);
    const b2 = await request(built.app)
      .post(`/api/events/${upcoming.id}/book`)
      .set('Authorization', buyer.authHeader)
      .send({ tickets: 2 })
      .expect(201);
    await request(built.app)
      .post(`/api/bookings/${b2.body.booking.id}/cancel`)
      .set('Authorization', buyer.authHeader)
      .expect(200);

    // Change event price to 999.00; historical revenue MUST stay 300.00
    await request(built.app)
      .put(`/api/events/${upcoming.id}`)
      .set('Authorization', adminAuth)
      .send({ ticketPrice: 999 })
      .expect(200);

    const response = await request(built.app)
      .get('/api/admin/dashboard/stats')
      .set('Authorization', adminAuth);

    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({
      totalUsers: 3, // admin + user + buyer
      totalEvents: 2,
      upcomingEvents: 1,
      pastEvents: 1,
      totalBookings: 2,
      confirmedBookings: 1,
      cancelledBookings: 1,
      totalTicketsSold: 3,
      availableSeats: 47, // upcoming event remaining seats
      bookingRevenue: '300.00',
    });
    expect(response.body.charts.bookingStatusDistribution).toEqual({
      confirmed: 1,
      cancelled: 1,
    });
    expect(response.body.charts.eventPopularity[0]).toMatchObject({
      eventId: upcoming.id,
      eventCode: 'UP-01',
      ticketsSold: 3,
      revenue: '300.00',
    });
    expect(response.body.charts.bookingsOverTime.length).toBeGreaterThanOrEqual(1);
    expect(response.body.recent.bookings[0].id).toBe(b2.body.booking.id);
    expect(
      response.body.recent.users.every((u: Record<string, unknown>) => !('password' in u)),
    ).toBe(true);
    expect(b1.body.booking.totalPrice).toBe('300.00');
  });
});

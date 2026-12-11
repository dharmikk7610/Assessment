import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('Admin events, users, and bookings APIs', () => {
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;
  let adminAuth: string;
  let userAuth: string;
  let userId: string;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    adminAuth = (await createUserWithToken(prisma, built.tokens, 'ADMIN')).authHeader;
    const normal = await createUserWithToken(prisma, built.tokens, 'USER');
    userAuth = normal.authHeader;
    userId = normal.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('enforces ADMIN authorization on all admin endpoints', async () => {
    const endpoints = [
      '/api/admin/events',
      '/api/admin/users',
      `/api/admin/users/${userId}`,
      `/api/admin/users/${userId}/bookings`,
      '/api/admin/bookings',
      `/api/admin/bookings/${UNKNOWN_ID}`,
      '/api/admin/activity-logs',
    ];

    for (const path of endpoints) {
      expect((await request(built.app).get(path)).status).toBe(401);
      expect((await request(built.app).get(path).set('Authorization', userAuth)).status).toBe(403);
    }
  });

  describe('GET /api/admin/events', () => {
    it('lists upcoming and past events with search by name/code, status filter, and booking stats', async () => {
      const rock = await insertEvent(prisma, {
        eventCode: 'ROCK-99',
        name: 'Rock Night',
        category: 'Music',
        ticketPrice: '120.00',
        totalSeats: 10,
      });
      await insertEvent(prisma, {
        eventCode: 'SOLD-01',
        name: 'Sold Out Show',
        category: 'Theater',
        totalSeats: 5,
        availableSeats: 0,
      });
      await insertEvent(prisma, {
        eventCode: 'OLD-01',
        name: 'Old Show',
        category: 'Music',
        eventDateTime: new Date('2020-01-01T18:00:00Z'),
      });

      await request(built.app)
        .post(`/api/events/${rock.id}/book`)
        .set('Authorization', userAuth)
        .send({ tickets: 2 })
        .expect(201);

      const byCode = await request(built.app)
        .get('/api/admin/events?q=ROCK-99')
        .set('Authorization', adminAuth);
      expect(byCode.status).toBe(200);
      expect(byCode.body.data).toHaveLength(1);
      expect(byCode.body.data[0]).toMatchObject({
        eventCode: 'ROCK-99',
        confirmedBookingsCount: 1,
        ticketsSold: 2,
        bookingRevenue: '240.00',
      });

      const soldOut = await request(built.app)
        .get('/api/admin/events?status=sold_out')
        .set('Authorization', adminAuth);
      expect(soldOut.body.data.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SOLD-01']);

      const past = await request(built.app)
        .get('/api/admin/events?status=past')
        .set('Authorization', adminAuth);
      expect(past.body.data.map((e: { eventCode: string }) => e.eventCode)).toEqual(['OLD-01']);
    });
  });

  describe('Admin User Management APIs', () => {
    it('lists users with search, role filter, booking count, and never exposes password hashes', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { name: 'Asha Patel', email: 'asha.patel@example.com' },
      });
      const event = await insertEvent(prisma);
      await request(built.app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', userAuth)
        .send({ tickets: 2 })
        .expect(201);

      const listRes = await request(built.app)
        .get('/api/admin/users?q=asha&role=USER')
        .set('Authorization', adminAuth);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0]).toMatchObject({
        id: userId,
        name: 'Asha Patel',
        email: 'asha.patel@example.com',
        role: 'USER',
        bookingsCount: 1,
      });
      expect(listRes.body.data[0]).not.toHaveProperty('password');

      const detailRes = await request(built.app)
        .get(`/api/admin/users/${userId}`)
        .set('Authorization', adminAuth);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.user).toMatchObject({
        id: userId,
        bookingsCount: 1,
        confirmedBookingsCount: 1,
        totalSpent: '999.98',
      });
      expect(detailRes.body.user).not.toHaveProperty('password');

      const historyRes = await request(built.app)
        .get(`/api/admin/users/${userId}/bookings`)
        .set('Authorization', adminAuth);
      expect(historyRes.status).toBe(200);
      expect(historyRes.body.data).toHaveLength(1);

      expect(
        (
          await request(built.app)
            .get(`/api/admin/users/${UNKNOWN_ID}`)
            .set('Authorization', adminAuth)
        ).status,
      ).toBe(404);
    });
  });

  describe('Admin Booking Management APIs', () => {
    it('lists and filters all bookings with snapshot pricing and returns single booking detail', async () => {
      const evt1 = await insertEvent(prisma, {
        eventCode: 'CONF-01',
        name: 'Cloud Conf',
        ticketPrice: '150.00',
      });
      const evt2 = await insertEvent(prisma, {
        eventCode: 'JAZZ-01',
        name: 'Jazz Night',
        ticketPrice: '80.00',
      });

      const b1 = await request(built.app)
        .post(`/api/events/${evt1.id}/book`)
        .set('Authorization', userAuth)
        .send({ tickets: 2 })
        .expect(201);
      const b2 = await request(built.app)
        .post(`/api/events/${evt2.id}/book`)
        .set('Authorization', userAuth)
        .send({ tickets: 1 })
        .expect(201);
      await request(built.app)
        .post(`/api/bookings/${b2.body.booking.id}/cancel`)
        .set('Authorization', userAuth)
        .expect(200);

      const confirmed = await request(built.app)
        .get(`/api/admin/bookings?status=CONFIRMED&eventId=${evt1.id}`)
        .set('Authorization', adminAuth);
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.data).toHaveLength(1);
      expect(confirmed.body.data[0]).toMatchObject({
        id: b1.body.booking.id,
        unitPrice: '150.00',
        totalPrice: '300.00',
        status: 'CONFIRMED',
        event: { eventCode: 'CONF-01', name: 'Cloud Conf' },
      });

      const byQuery = await request(built.app)
        .get('/api/admin/bookings?q=JAZZ-01')
        .set('Authorization', adminAuth);
      expect(byQuery.body.data).toHaveLength(1);
      expect(byQuery.body.data[0].id).toBe(b2.body.booking.id);

      const detail = await request(built.app)
        .get(`/api/admin/bookings/${b1.body.booking.id}`)
        .set('Authorization', adminAuth);
      expect(detail.status).toBe(200);
      expect(detail.body.booking).toMatchObject({
        id: b1.body.booking.id,
        user: { id: userId },
        event: { id: evt1.id },
      });

      expect(
        (
          await request(built.app)
            .get(`/api/admin/bookings/${UNKNOWN_ID}`)
            .set('Authorization', adminAuth)
        ).status,
      ).toBe(404);
    });
  });
});

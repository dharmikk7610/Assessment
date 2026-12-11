import request from 'supertest';
import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { createUserWithToken, insertEvent } from '../../helpers/fixtures';
import { buildTestApp } from '../../helpers/test-app';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

/**
 * Fires booking requests truly in parallel (Promise.all) against real PostgreSQL.
 * Each scenario runs several rounds so a lucky interleaving cannot hide a race.
 */
describe('Concurrent booking protection', () => {
  const ROUNDS = 5;
  let prisma: PrismaClient;
  let built: ReturnType<typeof buildTestApp>;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
    built = buildTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createUsers(count: number): Promise<string[]> {
    const users = await Promise.all(
      Array.from({ length: count }, () => createUserWithToken(prisma, built.tokens)),
    );
    return users.map((user) => user.authHeader);
  }

  function bookConcurrently(eventId: string, requests: Array<{ auth: string; tickets: number }>) {
    return Promise.all(
      requests.map(({ auth, tickets }) =>
        request(built.app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', auth)
          .send({ tickets }),
      ),
    );
  }

  /** The invariant that must hold no matter how requests interleave. */
  async function expectSeatsConsistent(eventId: string, totalSeats: number) {
    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    const booked = await prisma.booking.aggregate({
      where: { eventId, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });

    expect(event.availableSeats).toBeGreaterThanOrEqual(0);
    expect((booked._sum.tickets ?? 0) + event.availableSeats).toBe(totalSeats);
    return { availableSeats: event.availableSeats, bookedTickets: booked._sum.tickets ?? 0 };
  }

  it('lets only one of two simultaneous 4-ticket requests succeed when 5 seats remain', async () => {
    const [alice, bob] = (await createUsers(2)) as [string, string];

    for (let round = 0; round < ROUNDS; round += 1) {
      const event = await insertEvent(prisma, { totalSeats: 5 });

      const responses = await bookConcurrently(event.id, [
        { auth: alice, tickets: 4 },
        { auth: bob, tickets: 4 },
      ]);

      const statuses = responses.map((response) => response.status).sort();
      expect(statuses).toEqual([201, 409]);
      expect(responses.find((r) => r.status === 409)?.body.error.code).toBe('INSUFFICIENT_SEATS');
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
      expect(await expectSeatsConsistent(event.id, 5)).toEqual({
        availableSeats: 1,
        bookedTickets: 4,
      });
    }
  });

  it('sells exactly the available seats when 20 buyers race for 10 seats', async () => {
    const buyers = await createUsers(20);

    for (let round = 0; round < ROUNDS; round += 1) {
      const event = await insertEvent(prisma, { totalSeats: 10 });

      const responses = await bookConcurrently(
        event.id,
        buyers.map((auth) => ({ auth, tickets: 1 })),
      );

      expect(responses.filter((r) => r.status === 201)).toHaveLength(10);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(10);
      expect(await expectSeatsConsistent(event.id, 10)).toEqual({
        availableSeats: 0,
        bookedTickets: 10,
      });
    }
  });

  it('never oversells under a burst of mixed-size requests', async () => {
    const buyers = await createUsers(30);

    for (let round = 0; round < ROUNDS; round += 1) {
      const event = await insertEvent(prisma, { totalSeats: 25 });

      const responses = await bookConcurrently(
        event.id,
        buyers.map((auth, index) => ({ auth, tickets: (index % 3) + 1 })), // 1, 2, 3, 1, 2, 3...
      );

      // Every request got a definite answer: booked, or rejected for lack of seats
      for (const response of responses) {
        expect([201, 409]).toContain(response.status);
      }
      const ticketsSold = responses
        .filter((r) => r.status === 201)
        .reduce((sum, r) => sum + (r.body.booking.tickets as number), 0);

      const { bookedTickets } = await expectSeatsConsistent(event.id, 25);
      expect(bookedTickets).toBe(ticketsSold); // every 201 is a real, persisted booking
    }
  });
});

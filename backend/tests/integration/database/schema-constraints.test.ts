import { createPrismaClient } from '../../../src/config/database';
import type { PrismaClient } from '../../../src/generated/prisma/client';
import { getTestDatabaseUrl, resetDatabase } from '../../helpers/test-database';

/**
 * These tests prove the database itself enforces integrity, independent of
 * application code. They are the last line of defence against overselling,
 * duplicate codes and orphaned bookings.
 */
describe('Database schema constraints', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createPrismaClient(getTestDatabaseUrl());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const createUser = (email = 'user@example.com') =>
    prisma.user.create({ data: { name: 'Test User', email, password: 'hashed-password' } });

  const eventData = (
    overrides: Partial<Parameters<typeof prisma.event.create>[0]['data']> = {},
  ) => ({
    eventCode: 'EVT-001',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'Music',
    description: 'A live rock concert',
    eventDateTime: new Date('2030-01-01T18:00:00Z'),
    ticketPrice: '499.99',
    totalSeats: 100,
    availableSeats: 100,
    ...overrides,
  });

  const createBooking = async (overrides: { tickets?: number; totalPrice?: string } = {}) => {
    const user = await createUser();
    const event = await prisma.event.create({ data: eventData() });
    return prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: overrides.tickets ?? 2,
        unitPrice: '499.99',
        totalPrice: overrides.totalPrice ?? '999.98',
      },
    });
  };

  describe('defaults', () => {
    it('creates users with the USER role by default', async () => {
      const user = await createUser();

      expect(user.role).toBe('USER');
    });

    it('creates bookings as CONFIRMED with a booking timestamp', async () => {
      const booking = await createBooking();

      expect(booking.status).toBe('CONFIRMED');
      expect(booking.bookingDateTime).toBeInstanceOf(Date);
    });

    it('stores money as exact decimals', async () => {
      const booking = await createBooking();

      expect(booking.unitPrice.toString()).toBe('499.99');
      expect(booking.totalPrice.toString()).toBe('999.98');
    });
  });

  describe('unique constraints', () => {
    it('rejects a duplicate user email', async () => {
      await createUser('same@example.com');

      await expect(createUser('same@example.com')).rejects.toMatchObject({ code: 'P2002' });
    });

    it('rejects a duplicate event code', async () => {
      await prisma.event.create({ data: eventData() });

      await expect(prisma.event.create({ data: eventData() })).rejects.toMatchObject({
        code: 'P2002',
      });
    });
  });

  describe('referential integrity', () => {
    it('rejects a booking for a non-existent event', async () => {
      const user = await createUser();

      await expect(
        prisma.booking.create({
          data: {
            userId: user.id,
            eventId: '00000000-0000-0000-0000-000000000000',
            tickets: 1,
            unitPrice: '10.00',
            totalPrice: '10.00',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('prevents deleting an event that has bookings', async () => {
      const booking = await createBooking();

      await expect(prisma.event.delete({ where: { id: booking.eventId } })).rejects.toThrow();
      expect(await prisma.event.count()).toBe(1);
    });
  });

  describe('check constraints', () => {
    it('rejects negative available seats', async () => {
      await expect(
        prisma.event.create({ data: eventData({ availableSeats: -1 }) }),
      ).rejects.toThrow(/events_available_seats_non_negative/);
    });

    it('rejects available seats greater than total seats', async () => {
      await expect(
        prisma.event.create({ data: eventData({ totalSeats: 10, availableSeats: 11 }) }),
      ).rejects.toThrow(/events_available_seats_within_total/);
    });

    it('rejects an event with zero total seats', async () => {
      await expect(
        prisma.event.create({ data: eventData({ totalSeats: 0, availableSeats: 0 }) }),
      ).rejects.toThrow(/events_total_seats_positive/);
    });

    it('rejects a negative ticket price', async () => {
      await expect(
        prisma.event.create({ data: eventData({ ticketPrice: '-1.00' }) }),
      ).rejects.toThrow(/events_ticket_price_non_negative/);
    });

    it('rejects a decrement that would oversell an event', async () => {
      const event = await prisma.event.create({ data: eventData({ availableSeats: 3 }) });

      await expect(
        prisma.event.update({
          where: { id: event.id },
          data: { availableSeats: { decrement: 4 } },
        }),
      ).rejects.toThrow(/events_available_seats_non_negative/);

      const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(unchanged.availableSeats).toBe(3);
    });

    it('rejects a booking with fewer than 1 ticket', async () => {
      await expect(createBooking({ tickets: 0 })).rejects.toThrow(/bookings_tickets_positive/);
    });

    it('rejects a booking with a negative total price', async () => {
      await expect(createBooking({ totalPrice: '-5.00' })).rejects.toThrow(
        /bookings_total_price_non_negative/,
      );
    });
  });
});

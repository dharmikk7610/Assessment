import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '../../src/generated/prisma/client';
import type { TokenService } from '../../src/services/token.service';
import type { UserRole } from '../../src/types/auth';

/** Inserts a user straight into the DB and returns a ready-to-use Authorization header. */
export async function createUserWithToken(
  prisma: PrismaClient,
  tokens: TokenService,
  role: UserRole = 'USER',
) {
  const user = await prisma.user.create({
    data: {
      name: `${role} ${randomUUID().slice(0, 8)}`,
      email: `${role.toLowerCase()}-${randomUUID()}@example.com`,
      password: 'not-used-in-these-tests',
      role,
    },
  });
  return { user, authHeader: `Bearer ${tokens.sign({ id: user.id, role })}` };
}

/**
 * Inserts an event directly, bypassing API validation. Needed for states the API
 * refuses to create on purpose, such as events that have already started.
 */
export function insertEvent(
  prisma: PrismaClient,
  overrides: Partial<Prisma.EventCreateInput> = {},
) {
  const totalSeats = overrides.totalSeats ?? 100;
  return prisma.event.create({
    data: {
      eventCode: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'Music',
      description: 'A live rock concert',
      eventDateTime: new Date('2030-06-01T18:00:00Z'),
      ticketPrice: '499.99',
      totalSeats,
      availableSeats: totalSeats,
      ...overrides,
    },
  });
}

export const validEventBody = {
  eventCode: 'EVT-001',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  description: 'A live rock concert',
  eventDateTime: '2030-06-01T18:00:00.000Z',
  ticketPrice: 499.99,
  totalSeats: 100,
};

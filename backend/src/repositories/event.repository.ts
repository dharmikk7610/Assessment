import { ConflictError, NotFoundError } from '../errors/app-error';
import { Prisma, type Event, type PrismaClient } from '../generated/prisma/client';
import { containsInsensitive } from '../utils/sql';

/** Event as seen by the service layer: money is an exact 2-decimal string, never a float. */
export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  eventDateTime: Date;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export type NewEventData = Omit<EventRecord, 'id' | 'createdAt' | 'updatedAt'>;

export type EventUpdateData = Partial<
  Pick<
    EventRecord,
    'eventCode' | 'name' | 'venue' | 'category' | 'description' | 'eventDateTime' | 'ticketPrice'
  >
>;

export interface EventSearchCriteria {
  name?: string | undefined;
  venue?: string | undefined;
  category?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  /** Only events strictly after this instant (used to hide past events). */
  startsAfter?: Date | undefined;
  skip: number;
  take: number;
}

export type AddSeatsOutcome =
  | { outcome: 'UPDATED'; event: EventRecord }
  | { outcome: 'EVENT_NOT_FOUND' }
  | { outcome: 'EVENT_STARTED' }
  | { outcome: 'SEAT_LIMIT_EXCEEDED' };

export interface EventRepository {
  /** Atomically increases total AND available seats by the same amount for upcoming events. */
  addSeats(id: string, seats: number, maxTotalSeats: number, now: Date): Promise<AddSeatsOutcome>;
  create(data: NewEventData): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  findByCode(eventCode: string): Promise<EventRecord | null>;
  update(id: string, data: EventUpdateData): Promise<EventRecord>;
  delete(id: string): Promise<void>;
  countBookings(eventId: string): Promise<number>;
  search(criteria: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }>;
}

function toRecord(event: Event): EventRecord {
  return { ...event, ticketPrice: event.ticketPrice.toFixed(2) };
}

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: NewEventData): Promise<EventRecord> {
    return toRecord(await this.prisma.event.create({ data }));
  }

  async findById(id: string): Promise<EventRecord | null> {
    const event = await this.prisma.event.findUnique({ where: { id } });
    return event && toRecord(event);
  }

  async findByCode(eventCode: string): Promise<EventRecord | null> {
    const event = await this.prisma.event.findUnique({ where: { eventCode } });
    return event && toRecord(event);
  }

  async update(id: string, data: EventUpdateData): Promise<EventRecord> {
    try {
      return toRecord(await this.prisma.event.update({ where: { id }, data }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
        }
        if (error.code === 'P2003') {
          throw new ConflictError('EVENT_HAS_BOOKINGS', 'Cannot delete an event that has bookings');
        }
      }
      throw error;
    }
  }

  countBookings(eventId: string): Promise<number> {
    return this.prisma.booking.count({ where: { eventId } });
  }

  /**
   * Transactionally checks event start time + seat ceiling and increments both
   * total_seats and available_seats atomically, returning the updated row snapshot.
   */
  async addSeats(
    id: string,
    seats: number,
    maxTotalSeats: number,
    now: Date,
  ): Promise<AddSeatsOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: {
          id,
          eventDateTime: { gt: now },
          totalSeats: { lte: maxTotalSeats - seats },
        },
        data: { totalSeats: { increment: seats }, availableSeats: { increment: seats } },
      });

      const event = await tx.event.findUnique({ where: { id } });
      if (!event) return { outcome: 'EVENT_NOT_FOUND' };
      if (updated.count === 0) {
        return event.eventDateTime <= now
          ? { outcome: 'EVENT_STARTED' }
          : { outcome: 'SEAT_LIMIT_EXCEEDED' };
      }
      return { outcome: 'UPDATED', event: toRecord(event) };
    });
  }

  async search(criteria: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }> {
    // Prisma ignores filter keys whose value is undefined, so absent criteria simply drop out.
    // All values are sent as bound parameters, never concatenated into SQL.
    const where: Prisma.EventWhereInput = {
      name: containsInsensitive(criteria.name),
      venue: containsInsensitive(criteria.venue),
      category: criteria.category ? { equals: criteria.category, mode: 'insensitive' } : undefined,
      eventDateTime: { gte: criteria.from, lte: criteria.to, gt: criteria.startsAfter },
      ticketPrice: { gte: criteria.minPrice, lte: criteria.maxPrice },
    };

    // Run count + page in one transaction so the total matches the page that was read
    const [events, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({
        where,
        orderBy: [{ eventDateTime: 'asc' }, { id: 'asc' }], // id tie-breaker keeps paging stable
        skip: criteria.skip,
        take: criteria.take,
      }),
      this.prisma.event.count({ where }),
    ]);

    return { items: events.map(toRecord), total };
  }
}

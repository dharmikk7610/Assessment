import type { Event, Prisma, PrismaClient } from '../generated/prisma/client';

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

export interface EventRepository {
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

/**
 * Prisma's `contains` becomes SQL `ILIKE '%value%'` WITHOUT escaping the value, so a user
 * typing "%" or "_" would match everything. Escape LIKE metacharacters (backslash is
 * PostgreSQL's default LIKE escape character) so search text is matched literally.
 */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

const containsInsensitive = (value: string | undefined) =>
  value ? { contains: escapeLikePattern(value), mode: 'insensitive' as const } : undefined;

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
    return toRecord(await this.prisma.event.update({ where: { id }, data }));
  }

  async delete(id: string): Promise<void> {
    await this.prisma.event.delete({ where: { id } });
  }

  countBookings(eventId: string): Promise<number> {
    return this.prisma.booking.count({ where: { eventId } });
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

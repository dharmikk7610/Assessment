import { ConflictError, NotFoundError, ValidationError } from '../errors/app-error';
import type { EventRecord, EventRepository } from '../repositories/event.repository';
import type { Paginated } from '../types/pagination';
import type {
  CreateEventInput,
  ListEventsQuery,
  SearchEventsQuery,
  UpdateEventInput,
} from '../validators/event.validators';

export type EventDto = EventRecord;

/** Event management rules. The clock is injected so "in the future" is testable. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(input: CreateEventInput): Promise<EventDto> {
    this.assertInFuture(input.eventDateTime);
    await this.assertCodeAvailable(input.eventCode);

    return this.events.create({
      ...input,
      ticketPrice: input.ticketPrice.toFixed(2),
      availableSeats: input.totalSeats,
    });
  }

  async getById(id: string): Promise<EventDto> {
    const event = await this.events.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }
    return event;
  }

  async list(query: ListEventsQuery | SearchEventsQuery): Promise<Paginated<EventDto>> {
    const { page, limit, includePast, ...filters } = query;

    const { items, total } = await this.events.search({
      ...filters,
      startsAfter: includePast ? undefined : this.now(),
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async update(id: string, input: UpdateEventInput): Promise<EventDto> {
    await this.getById(id);
    if (input.eventDateTime) {
      this.assertInFuture(input.eventDateTime);
    }
    if (input.eventCode) {
      await this.assertCodeAvailable(input.eventCode, id);
    }

    const { ticketPrice, ...rest } = input;
    return this.events.update(id, {
      ...rest,
      ...(ticketPrice !== undefined && { ticketPrice: ticketPrice.toFixed(2) }),
    });
  }

  async delete(id: string): Promise<void> {
    await this.getById(id);
    // Bookings are financial records (and the FK is RESTRICT), so they must never be orphaned
    if ((await this.events.countBookings(id)) > 0) {
      throw new ConflictError('EVENT_HAS_BOOKINGS', 'Cannot delete an event that has bookings');
    }
    await this.events.delete(id);
  }

  private assertInFuture(eventDateTime: Date): void {
    if (eventDateTime <= this.now()) {
      throw new ValidationError([
        { field: 'eventDateTime', message: 'eventDateTime must be in the future' },
      ]);
    }
  }

  /** A code is available if unused, or used only by the event being updated. */
  private async assertCodeAvailable(eventCode: string, currentEventId?: string): Promise<void> {
    const existing = await this.events.findByCode(eventCode);
    if (existing && existing.id !== currentEventId) {
      throw new ConflictError('DUPLICATE_EVENT_CODE', `Event code ${eventCode} is already in use`);
    }
  }
}

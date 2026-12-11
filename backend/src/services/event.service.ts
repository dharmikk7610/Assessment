import { ConflictError, NotFoundError, ValidationError } from '../errors/app-error';
import type { EventRecord, EventRepository } from '../repositories/event.repository';
import { paginate, type Paginated } from '../types/pagination';
import {
  MAX_SEATS,
  type CreateEventInput,
  type ListEventsQuery,
  type SearchEventsQuery,
  type UpdateEventInput,
} from '../validators/event.validators';
import { noopAuditLogger, type AuditContext, type AuditLogger } from './audit-log.service';

export type EventDto = EventRecord;

/** Event management rules. The clock is injected so "in the future" is testable. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly audit: AuditLogger = noopAuditLogger,
  ) {}

  async create(input: CreateEventInput, context: AuditContext = {}): Promise<EventDto> {
    this.assertInFuture(input.eventDateTime);
    await this.assertCodeAvailable(input.eventCode);

    const created = await this.events.create({
      ...input,
      ticketPrice: input.ticketPrice.toFixed(2),
      availableSeats: input.totalSeats,
    });

    await this.audit.record({
      actorId: context.actorId ?? null,
      action: 'EVENT_CREATED',
      entityType: 'EVENT',
      entityId: created.id,
      metadata: { eventCode: created.eventCode, totalSeats: created.totalSeats },
      ipAddress: context.ipAddress ?? null,
    });

    return created;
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

    return paginate(items, page, limit, total);
  }

  async update(id: string, input: UpdateEventInput, context: AuditContext = {}): Promise<EventDto> {
    const existing = await this.getById(id);
    if (existing.eventDateTime <= this.now()) {
      throw new ConflictError(
        'EVENT_STARTED',
        'This event has already started and can no longer be updated',
      );
    }
    if (input.eventDateTime) {
      this.assertInFuture(input.eventDateTime);
    }
    if (input.eventCode) {
      await this.assertCodeAvailable(input.eventCode, id);
    }

    const { ticketPrice, ...rest } = input;
    const updated = await this.events.update(id, {
      ...rest,
      ...(ticketPrice !== undefined && { ticketPrice: ticketPrice.toFixed(2) }),
    });

    await this.audit.record({
      actorId: context.actorId ?? null,
      action: 'EVENT_UPDATED',
      entityType: 'EVENT',
      entityId: updated.id,
      metadata: { eventCode: updated.eventCode, updatedFields: Object.keys(input).join(',') },
      ipAddress: context.ipAddress ?? null,
    });

    return updated;
  }

  async delete(id: string, context: AuditContext = {}): Promise<void> {
    const existing = await this.getById(id);
    // Bookings are financial records (and the FK is RESTRICT), so they must never be orphaned
    if ((await this.events.countBookings(id)) > 0) {
      throw new ConflictError('EVENT_HAS_BOOKINGS', 'Cannot delete an event that has bookings');
    }
    await this.events.delete(id);

    await this.audit.record({
      actorId: context.actorId ?? null,
      action: 'EVENT_DELETED',
      entityType: 'EVENT',
      entityId: id,
      metadata: { eventCode: existing.eventCode },
      ipAddress: context.ipAddress ?? null,
    });
  }

  async addSeats(id: string, seats: number, context: AuditContext = {}): Promise<EventDto> {
    const result = await this.events.addSeats(id, seats, MAX_SEATS, this.now());

    switch (result.outcome) {
      case 'UPDATED':
        await this.audit.record({
          actorId: context.actorId ?? null,
          action: 'SEATS_ADDED',
          entityType: 'EVENT',
          entityId: result.event.id,
          metadata: {
            eventCode: result.event.eventCode,
            seatsAdded: seats,
            totalSeats: result.event.totalSeats,
          },
          ipAddress: context.ipAddress ?? null,
        });
        return result.event;
      case 'EVENT_NOT_FOUND':
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      case 'EVENT_STARTED':
        throw new ConflictError(
          'EVENT_STARTED',
          'This event has already started; seats can no longer be added',
        );
      case 'SEAT_LIMIT_EXCEEDED':
        throw new ConflictError(
          'SEAT_LIMIT_EXCEEDED',
          `An event cannot have more than ${MAX_SEATS} seats`,
        );
    }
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

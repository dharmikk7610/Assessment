import { randomUUID } from 'node:crypto';
import type {
  AddSeatsOutcome,
  EventRecord,
  EventRepository,
  EventSearchCriteria,
  EventUpdateData,
  NewEventData,
} from '../../src/repositories/event.repository';

/**
 * Test double for service unit tests. Search FILTERING is intentionally not reimplemented
 * here — it is the real SQL query that matters, so it is covered by integration tests
 * against PostgreSQL. This fake only records the criteria the service passed in.
 */
export class InMemoryEventRepository implements EventRepository {
  private readonly events = new Map<string, EventRecord>();
  private readonly bookingCounts = new Map<string, number>();
  lastSearchCriteria: EventSearchCriteria | undefined;

  async create(data: NewEventData): Promise<EventRecord> {
    const now = new Date();
    const event: EventRecord = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
    this.events.set(event.id, event);
    return event;
  }

  async findById(id: string): Promise<EventRecord | null> {
    return this.events.get(id) ?? null;
  }

  async findByCode(eventCode: string): Promise<EventRecord | null> {
    return [...this.events.values()].find((event) => event.eventCode === eventCode) ?? null;
  }

  async update(id: string, data: EventUpdateData): Promise<EventRecord> {
    const existing = this.events.get(id);
    if (!existing) throw new Error(`InMemoryEventRepository: no event ${id}`);
    const updated = { ...existing, ...data, updatedAt: new Date() };
    this.events.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.events.delete(id);
  }

  async countBookings(eventId: string): Promise<number> {
    return this.bookingCounts.get(eventId) ?? 0;
  }

  async search(criteria: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }> {
    this.lastSearchCriteria = criteria;
    const all = [...this.events.values()];
    return { items: all.slice(criteria.skip, criteria.skip + criteria.take), total: all.length };
  }

  async addSeats(
    id: string,
    seats: number,
    maxTotalSeats: number,
    now: Date,
  ): Promise<AddSeatsOutcome> {
    const existing = this.events.get(id);
    if (!existing) return { outcome: 'EVENT_NOT_FOUND' };
    if (existing.eventDateTime <= now) return { outcome: 'EVENT_STARTED' };
    if (existing.totalSeats + seats > maxTotalSeats) return { outcome: 'SEAT_LIMIT_EXCEEDED' };
    const updated = {
      ...existing,
      totalSeats: existing.totalSeats + seats,
      availableSeats: existing.availableSeats + seats,
    };
    this.events.set(id, updated);
    return { outcome: 'UPDATED', event: updated };
  }

  setAvailableSeats(eventId: string, availableSeats: number): void {
    const existing = this.events.get(eventId);
    if (existing) this.events.set(eventId, { ...existing, availableSeats });
  }

  setBookingCount(eventId: string, count: number): void {
    this.bookingCounts.set(eventId, count);
  }
}

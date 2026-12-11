import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../errors/app-error';
import type { BookingRecord, BookingRepository } from '../repositories/booking.repository';
import { paginate, type Paginated } from '../types/pagination';
import type { MyBookingsQuery } from '../validators/booking.validators';
import { noopAuditLogger, type AuditContext, type AuditLogger } from './audit-log.service';

export type BookingDto = BookingRecord;

/**
 * Booking rules. Seat changes and booking writes happen atomically in the repository
 * (one database transaction each); this service turns each outcome into the right API error.
 */
export class BookingService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly audit: AuditLogger = noopAuditLogger,
  ) {}

  async book(
    userId: string,
    eventId: string,
    tickets: number,
    context: AuditContext = {},
  ): Promise<BookingDto> {
    const result = await this.bookings.bookTickets({ userId, eventId, tickets, now: this.now() });

    switch (result.outcome) {
      case 'BOOKED':
        await this.audit.record({
          actorId: userId,
          action: 'BOOKING_CREATED',
          entityType: 'BOOKING',
          entityId: result.booking.id,
          metadata: {
            eventId,
            eventCode: result.booking.event.eventCode,
            tickets,
            totalPrice: result.booking.totalPrice,
          },
          ipAddress: context.ipAddress ?? null,
        });
        return result.booking;
      case 'USER_NOT_FOUND':
        throw new UnauthorizedError('Authenticated user no longer exists', 'USER_NOT_FOUND');
      case 'EVENT_NOT_FOUND':
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      case 'EVENT_STARTED':
        throw new ConflictError(
          'EVENT_STARTED',
          'This event has already started; booking is closed',
        );
      case 'INSUFFICIENT_SEATS':
        throw new ConflictError(
          'INSUFFICIENT_SEATS',
          `Only ${result.availableSeats} seat(s) available`,
        );
    }
  }

  async cancel(userId: string, bookingId: string, context: AuditContext = {}): Promise<BookingDto> {
    const result = await this.bookings.cancelBooking({ bookingId, userId, now: this.now() });

    switch (result.outcome) {
      case 'CANCELLED':
        await this.audit.record({
          actorId: userId,
          action: 'BOOKING_CANCELLED',
          entityType: 'BOOKING',
          entityId: result.booking.id,
          metadata: {
            eventId: result.booking.eventId,
            eventCode: result.booking.event.eventCode,
            tickets: result.booking.tickets,
          },
          ipAddress: context.ipAddress ?? null,
        });
        return result.booking;
      case 'BOOKING_NOT_FOUND':
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      case 'NOT_OWNER':
        throw new ForbiddenError('You can only cancel your own bookings', 'NOT_BOOKING_OWNER');
      case 'ALREADY_CANCELLED':
        throw new ConflictError('ALREADY_CANCELLED', 'This booking is already cancelled');
      case 'EVENT_STARTED':
        throw new ConflictError(
          'EVENT_STARTED',
          'This event has already started; the booking can no longer be cancelled',
        );
    }
  }

  async listForUser(
    userId: string,
    { page, limit }: MyBookingsQuery,
  ): Promise<Paginated<BookingDto>> {
    const { items, total } = await this.bookings.findByUser(userId, {
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(items, page, limit, total);
  }
}

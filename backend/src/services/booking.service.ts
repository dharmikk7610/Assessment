import { ConflictError, ForbiddenError, NotFoundError } from '../errors/app-error';
import type { BookingRecord, BookingRepository } from '../repositories/booking.repository';
import type { Paginated } from '../types/pagination';
import type { MyBookingsQuery } from '../validators/booking.validators';

export type BookingDto = BookingRecord;

/**
 * Booking rules. Seat changes and booking writes happen atomically in the repository
 * (one database transaction each); this service turns each outcome into the right API error.
 */
export class BookingService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async book(userId: string, eventId: string, tickets: number): Promise<BookingDto> {
    const result = await this.bookings.bookTickets({ userId, eventId, tickets, now: this.now() });

    switch (result.outcome) {
      case 'BOOKED':
        return result.booking;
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

  async cancel(userId: string, bookingId: string): Promise<BookingDto> {
    const result = await this.bookings.cancelBooking({ bookingId, userId, now: this.now() });

    switch (result.outcome) {
      case 'CANCELLED':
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
    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}

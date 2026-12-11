import { ConflictError, NotFoundError } from '../errors/app-error';
import type { BookingRecord, BookingRepository } from '../repositories/booking.repository';

export type BookingDto = BookingRecord;

/**
 * Booking rules. The seat check, seat decrement and booking insert happen atomically in
 * the repository (one database transaction); this service turns each outcome into the
 * right API response.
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
}

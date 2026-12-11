import type { Booking, PrismaClient } from '../generated/prisma/client';
import { calculateTotalPrice } from '../utils/money';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  eventDateTime: Date;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at the moment of booking (snapshot) */
  unitPrice: string;
  totalPrice: string;
  bookingDateTime: Date;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
  event: BookingEventSummary;
}

export interface BookTicketsRequest {
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

/** Explicit result instead of exceptions, so the service decides how each case maps to HTTP. */
export type BookTicketsOutcome =
  | { outcome: 'BOOKED'; booking: BookingRecord }
  | { outcome: 'EVENT_NOT_FOUND' }
  | { outcome: 'EVENT_STARTED' }
  | { outcome: 'INSUFFICIENT_SEATS'; availableSeats: number };

export interface BookingRepository {
  bookTickets(request: BookTicketsRequest): Promise<BookTicketsOutcome>;
}

const eventSummarySelect = {
  id: true,
  eventCode: true,
  name: true,
  venue: true,
  eventDateTime: true,
} as const;

function toRecord(booking: Booking & { event: BookingEventSummary }): BookingRecord {
  return {
    ...booking,
    unitPrice: booking.unitPrice.toFixed(2),
    totalPrice: booking.totalPrice.toFixed(2),
  };
}

export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Concurrency-safe booking. The seat check and the decrement are ONE conditional SQL statement:
   *
   *   UPDATE events SET available_seats = available_seats - $tickets
   *   WHERE id = $id AND available_seats >= $tickets AND event_date_time > $now
   *
   * PostgreSQL row-locks the event while updating it. A concurrent booking for the same event
   * waits for that lock, then RE-EVALUATES the WHERE clause against the committed row; if the
   * seats are gone it updates 0 rows. So a stale "seats available" read can never be acted on.
   *
   * The decrement and the booking insert share one transaction: if the insert fails, the
   * decrement rolls back (no partial bookings). The row lock is held until commit, so the
   * price read below is the price at the moment the seats were claimed (price snapshot).
   */
  async bookTickets({
    userId,
    eventId,
    tickets,
    now,
  }: BookTicketsRequest): Promise<BookTicketsOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.event.updateMany({
        where: { id: eventId, availableSeats: { gte: tickets }, eventDateTime: { gt: now } },
        data: { availableSeats: { decrement: tickets } },
      });

      if (claimed.count === 0) {
        // Nothing was changed; work out why so the caller gets a precise error
        const event = await tx.event.findUnique({
          where: { id: eventId },
          select: { eventDateTime: true, availableSeats: true },
        });
        if (!event) return { outcome: 'EVENT_NOT_FOUND' };
        if (event.eventDateTime <= now) return { outcome: 'EVENT_STARTED' };
        return { outcome: 'INSUFFICIENT_SEATS', availableSeats: event.availableSeats };
      }

      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { ticketPrice: true },
      });
      const unitPrice = event.ticketPrice.toFixed(2);
      const booking = await tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          unitPrice,
          totalPrice: calculateTotalPrice(unitPrice, tickets),
          bookingDateTime: now,
        },
        include: { event: { select: eventSummarySelect } },
      });

      return { outcome: 'BOOKED', booking: toRecord(booking) };
    });
  }
}

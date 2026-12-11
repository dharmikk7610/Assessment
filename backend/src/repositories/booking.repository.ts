import { Prisma, type Booking, type PrismaClient } from '../generated/prisma/client';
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
  | { outcome: 'USER_NOT_FOUND' }
  | { outcome: 'EVENT_NOT_FOUND' }
  | { outcome: 'EVENT_STARTED' }
  | { outcome: 'INSUFFICIENT_SEATS'; availableSeats: number };

export interface CancelBookingRequest {
  bookingId: string;
  userId: string;
  now: Date;
}

export type CancelBookingOutcome =
  | { outcome: 'CANCELLED'; booking: BookingRecord }
  | { outcome: 'BOOKING_NOT_FOUND' }
  | { outcome: 'NOT_OWNER' }
  | { outcome: 'ALREADY_CANCELLED' }
  | { outcome: 'EVENT_STARTED' };

export interface PageRequest {
  skip: number;
  take: number;
}

export interface BookingRepository {
  bookTickets(request: BookTicketsRequest): Promise<BookTicketsOutcome>;
  cancelBooking(request: CancelBookingRequest): Promise<CancelBookingOutcome>;
  findByUser(userId: string, page: PageRequest): Promise<{ items: BookingRecord[]; total: number }>;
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
   * The decrement and the booking insert share one transaction: if the insert fails (e.g. a
   * deleted user causing FK violation P2003), the decrement rolls back cleanly (no partial bookings).
   */
  async bookTickets({
    userId,
    eventId,
    tickets,
    now,
  }: BookTicketsRequest): Promise<BookTicketsOutcome> {
    try {
      return await this.prisma.$transaction(async (tx) => {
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
    } catch (error) {
      // If the user was deleted while holding a valid JWT, booking.create fails the user FK (P2003).
      // The transaction has already rolled back the seat decrement; report USER_NOT_FOUND cleanly.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        const existingUser = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { id: true },
        });
        if (!existingUser) {
          return { outcome: 'USER_NOT_FOUND' };
        }
        return { outcome: 'EVENT_NOT_FOUND' };
      }
      throw error;
    }
  }

  /**
   * Concurrency-safe cancellation, using the same pattern as booking:
   *
   *   UPDATE bookings SET status = 'CANCELLED'
   *   WHERE id = $id AND user_id = $me AND status = 'CONFIRMED' AND <event starts after now>
   *
   * Only the request whose UPDATE changes a row restores seats, in the same transaction.
   * A concurrent duplicate waits for the booking's row lock, re-checks status = 'CONFIRMED',
   * finds it false and changes nothing — so seats are restored exactly once.
   */
  async cancelBooking({
    bookingId,
    userId,
    now,
  }: CancelBookingRequest): Promise<CancelBookingOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: 'CONFIRMED',
          event: { eventDateTime: { gt: now } },
        },
        data: { status: 'CANCELLED' },
      });

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: { select: eventSummarySelect } },
      });

      if (!booking) return { outcome: 'BOOKING_NOT_FOUND' };

      if (cancelled.count === 0) {
        // Diagnose in this order so a non-owner never learns anything about the booking's state
        if (booking.userId !== userId) return { outcome: 'NOT_OWNER' };
        if (booking.status === 'CANCELLED') return { outcome: 'ALREADY_CANCELLED' };
        return { outcome: 'EVENT_STARTED' };
      }

      // count === 1 guarantees the booking was updated by this transaction; restore its seats
      await tx.event.update({
        where: { id: booking.eventId },
        data: { availableSeats: { increment: booking.tickets } },
      });

      return { outcome: 'CANCELLED', booking: toRecord(booking) };
    });
  }

  async findByUser(
    userId: string,
    { skip, take }: PageRequest,
  ): Promise<{ items: BookingRecord[]; total: number }> {
    const [bookings, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where: { userId },
        include: { event: { select: eventSummarySelect } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.booking.count({ where: { userId } }),
    ]);
    return { items: bookings.map(toRecord), total };
  }
}

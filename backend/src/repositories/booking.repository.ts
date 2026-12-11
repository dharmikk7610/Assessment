import type { Booking, Event, PrismaClient } from '../generated/prisma/client';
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

  async bookTickets({ userId, eventId, tickets, now }: BookTicketsRequest): Promise<BookTicketsOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const event: Event | null = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) return { outcome: 'EVENT_NOT_FOUND' };
      if (event.eventDateTime <= now) return { outcome: 'EVENT_STARTED' };
      if (event.availableSeats < tickets) {
        return { outcome: 'INSUFFICIENT_SEATS', availableSeats: event.availableSeats };
      }

      await tx.event.update({
        where: { id: eventId },
        data: { availableSeats: event.availableSeats - tickets },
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

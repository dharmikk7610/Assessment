import type {
  BookingRecord,
  BookingRepository,
  CancelBookingOutcome,
} from '../../../src/repositories/booking.repository';
import { BookingService } from '../../../src/services/booking.service';

const NOW = new Date('2030-01-01T12:00:00Z');

const cancelledBooking: BookingRecord = {
  id: 'booking-1',
  userId: 'user-1',
  eventId: 'event-1',
  tickets: 2,
  unitPrice: '100.00',
  totalPrice: '200.00',
  bookingDateTime: NOW,
  status: 'CANCELLED',
  createdAt: NOW,
  updatedAt: NOW,
  event: {
    id: 'event-1',
    eventCode: 'EVT-001',
    name: 'Rock Night',
    venue: 'City Arena',
    eventDateTime: new Date('2030-06-01T18:00:00Z'),
  },
};

function createService(overrides: Partial<jest.Mocked<BookingRepository>> = {}) {
  const repository = {
    bookTickets: jest.fn(),
    cancelBooking: jest.fn(),
    findByUser: jest.fn(),
    ...overrides,
  } as jest.Mocked<BookingRepository>;
  return { repository, service: new BookingService(repository, () => NOW) };
}

describe('BookingService.cancel', () => {
  const cancelReturning = (outcome: CancelBookingOutcome) =>
    createService({ cancelBooking: jest.fn().mockResolvedValue(outcome) });

  it('passes booking id, caller and current time to the repository', async () => {
    const { service, repository } = cancelReturning({
      outcome: 'CANCELLED',
      booking: cancelledBooking,
    });

    await service.cancel('user-1', 'booking-1');

    expect(repository.cancelBooking).toHaveBeenCalledWith({
      bookingId: 'booking-1',
      userId: 'user-1',
      now: NOW,
    });
  });

  it('returns the cancelled booking', async () => {
    const { service } = cancelReturning({ outcome: 'CANCELLED', booking: cancelledBooking });

    await expect(service.cancel('user-1', 'booking-1')).resolves.toEqual(cancelledBooking);
  });

  it.each([
    [{ outcome: 'BOOKING_NOT_FOUND' } as const, 404, 'BOOKING_NOT_FOUND'],
    [{ outcome: 'NOT_OWNER' } as const, 403, 'NOT_BOOKING_OWNER'],
    [{ outcome: 'ALREADY_CANCELLED' } as const, 409, 'ALREADY_CANCELLED'],
    [{ outcome: 'EVENT_STARTED' } as const, 409, 'EVENT_STARTED'],
  ])('maps %p to HTTP %i %s', async (outcome, statusCode, code) => {
    const { service } = cancelReturning(outcome);

    await expect(service.cancel('user-1', 'booking-1')).rejects.toMatchObject({
      statusCode,
      code,
    });
  });
});

describe('BookingService.listForUser', () => {
  it('requests the right page for the caller and returns pagination metadata', async () => {
    const { service, repository } = createService({
      findByUser: jest.fn().mockResolvedValue({ items: [cancelledBooking], total: 21 }),
    });

    const result = await service.listForUser('user-1', { page: 3, limit: 10 });

    expect(repository.findByUser).toHaveBeenCalledWith('user-1', { skip: 20, take: 10 });
    expect(result).toEqual({
      data: [cancelledBooking],
      pagination: { page: 3, limit: 10, total: 21, totalPages: 3 },
    });
  });
});

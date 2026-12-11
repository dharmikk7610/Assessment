import type {
  BookingRecord,
  BookingRepository,
  BookTicketsOutcome,
} from '../../../src/repositories/booking.repository';
import { BookingService } from '../../../src/services/booking.service';

const NOW = new Date('2030-01-01T12:00:00Z');

const sampleBooking: BookingRecord = {
  id: 'booking-1',
  userId: 'user-1',
  eventId: 'event-1',
  tickets: 2,
  unitPrice: '499.99',
  totalPrice: '999.98',
  bookingDateTime: NOW,
  status: 'CONFIRMED',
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

function serviceReturning(outcome: BookTicketsOutcome) {
  const repository: jest.Mocked<Pick<BookingRepository, 'bookTickets'>> = {
    bookTickets: jest.fn().mockResolvedValue(outcome),
  };
  return {
    repository,
    service: new BookingService(repository as unknown as BookingRepository, () => NOW),
  };
}

describe('BookingService.book', () => {
  it('passes the user, event, ticket count and current time to the repository', async () => {
    const { service, repository } = serviceReturning({ outcome: 'BOOKED', booking: sampleBooking });

    await service.book('user-1', 'event-1', 2);

    expect(repository.bookTickets).toHaveBeenCalledWith({
      userId: 'user-1',
      eventId: 'event-1',
      tickets: 2,
      now: NOW,
    });
  });

  it('returns the booking when it succeeds', async () => {
    const { service } = serviceReturning({ outcome: 'BOOKED', booking: sampleBooking });

    await expect(service.book('user-1', 'event-1', 2)).resolves.toEqual(sampleBooking);
  });

  it('maps EVENT_NOT_FOUND to 404', async () => {
    const { service } = serviceReturning({ outcome: 'EVENT_NOT_FOUND' });

    await expect(service.book('user-1', 'event-1', 2)).rejects.toMatchObject({
      statusCode: 404,
      code: 'EVENT_NOT_FOUND',
    });
  });

  it('maps EVENT_STARTED to 409', async () => {
    const { service } = serviceReturning({ outcome: 'EVENT_STARTED' });

    await expect(service.book('user-1', 'event-1', 2)).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_STARTED',
    });
  });

  it('maps INSUFFICIENT_SEATS to 409 and reports how many seats remain', async () => {
    const { service } = serviceReturning({ outcome: 'INSUFFICIENT_SEATS', availableSeats: 3 });

    await expect(service.book('user-1', 'event-1', 4)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seat(s) available',
    });
  });

  it('maps USER_NOT_FOUND to 401', async () => {
    const { service } = serviceReturning({ outcome: 'USER_NOT_FOUND' });

    await expect(service.book('user-1', 'event-1', 1)).rejects.toMatchObject({
      statusCode: 401,
      code: 'USER_NOT_FOUND',
    });
  });
});

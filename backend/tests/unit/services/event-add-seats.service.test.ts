import { EventService } from '../../../src/services/event.service';
import { InMemoryEventRepository } from '../../helpers/in-memory-event-repository';

const NOW = new Date('2030-01-01T12:00:00Z');

describe('EventService.addSeats', () => {
  let repository: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    repository = new InMemoryEventRepository();
    service = new EventService(repository, () => NOW);
  });

  const createEvent = (totalSeats = 10) =>
    service.create({
      eventCode: 'EVT-001',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'Music',
      description: 'A live rock concert',
      eventDateTime: new Date('2030-06-01T18:00:00Z'),
      ticketPrice: 100,
      totalSeats,
    });

  it('increases total and available seats by the same amount', async () => {
    const event = await createEvent(10);
    repository.setAvailableSeats(event.id, 4); // 6 seats already sold

    const updated = await service.addSeats(event.id, 5);

    expect(updated).toMatchObject({ totalSeats: 15, availableSeats: 9 });
  });

  it('throws 404 EVENT_NOT_FOUND for an unknown event', async () => {
    await expect(service.addSeats('3b241101-e2bb-4255-8caf-4136c566a962', 5)).rejects.toMatchObject(
      { statusCode: 404, code: 'EVENT_NOT_FOUND' },
    );
  });

  it('throws 409 SEAT_LIMIT_EXCEEDED when the total would exceed 1,000,000', async () => {
    const event = await createEvent(999_999);

    await expect(service.addSeats(event.id, 2)).rejects.toMatchObject({
      statusCode: 409,
      code: 'SEAT_LIMIT_EXCEEDED',
    });
    await expect(repository.findById(event.id)).resolves.toMatchObject({ totalSeats: 999_999 });
  });

  it('throws 409 EVENT_STARTED when trying to add seats to an already-started event', async () => {
    const event = await createEvent(10);
    const afterStartService = new EventService(repository, () => new Date('2030-06-01T18:00:00Z'));

    await expect(afterStartService.addSeats(event.id, 5)).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_STARTED',
    });
    await expect(repository.findById(event.id)).resolves.toMatchObject({
      totalSeats: 10,
      availableSeats: 10,
    });
  });
});

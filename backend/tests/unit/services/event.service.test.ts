import { EventService } from '../../../src/services/event.service';
import type { CreateEventInput } from '../../../src/validators/event.validators';
import { InMemoryEventRepository } from '../../helpers/in-memory-event-repository';

const NOW = new Date('2030-01-01T12:00:00Z');
const UNKNOWN_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

const newEvent = (overrides: Partial<CreateEventInput> = {}): CreateEventInput => ({
  eventCode: 'EVT-001',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  description: 'A live rock concert',
  eventDateTime: new Date('2030-06-01T18:00:00Z'),
  ticketPrice: 499.99,
  totalSeats: 100,
  ...overrides,
});

describe('EventService', () => {
  let repository: InMemoryEventRepository;
  let service: EventService;

  beforeEach(() => {
    repository = new InMemoryEventRepository();
    service = new EventService(repository, () => NOW);
  });

  describe('create', () => {
    it('creates an event with all seats available and an exact 2-decimal price', async () => {
      const event = await service.create(newEvent());

      expect(event).toMatchObject({
        eventCode: 'EVT-001',
        ticketPrice: '499.99',
        totalSeats: 100,
        availableSeats: 100,
      });
    });

    it('stores whole-number prices with two decimals', async () => {
      const event = await service.create(newEvent({ ticketPrice: 500 }));

      expect(event.ticketPrice).toBe('500.00');
    });

    it('rejects a duplicate event code with 409 DUPLICATE_EVENT_CODE', async () => {
      await service.create(newEvent());

      await expect(service.create(newEvent({ name: 'Another' }))).rejects.toMatchObject({
        statusCode: 409,
        code: 'DUPLICATE_EVENT_CODE',
      });
    });

    it('rejects an event dated in the past', async () => {
      await expect(
        service.create(newEvent({ eventDateTime: new Date('2029-12-31T23:59:59Z') })),
      ).rejects.toMatchObject({
        statusCode: 400,
        details: [{ field: 'eventDateTime', message: 'eventDateTime must be in the future' }],
      });
    });
  });

  describe('getById', () => {
    it('returns an existing event', async () => {
      const created = await service.create(newEvent());

      await expect(service.getById(created.id)).resolves.toMatchObject({ id: created.id });
    });

    it('throws 404 EVENT_NOT_FOUND for an unknown id', async () => {
      await expect(service.getById(UNKNOWN_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'EVENT_NOT_FOUND',
      });
    });
  });

  describe('update', () => {
    it('updates the given fields and leaves seats untouched', async () => {
      const created = await service.create(newEvent());

      const updated = await service.update(created.id, { name: 'Jazz Night', ticketPrice: 250 });

      expect(updated).toMatchObject({
        name: 'Jazz Night',
        ticketPrice: '250.00',
        totalSeats: 100,
        availableSeats: 100,
      });
    });

    it('allows keeping the event’s own code', async () => {
      const created = await service.create(newEvent());

      await expect(service.update(created.id, { eventCode: 'EVT-001' })).resolves.toMatchObject({
        eventCode: 'EVT-001',
      });
    });

    it('rejects changing the code to one used by another event', async () => {
      await service.create(newEvent({ eventCode: 'EVT-001' }));
      const second = await service.create(newEvent({ eventCode: 'EVT-002' }));

      await expect(service.update(second.id, { eventCode: 'EVT-001' })).rejects.toMatchObject({
        statusCode: 409,
        code: 'DUPLICATE_EVENT_CODE',
      });
    });

    it('rejects rescheduling into the past', async () => {
      const created = await service.create(newEvent());

      await expect(
        service.update(created.id, { eventDateTime: new Date('2029-01-01T00:00:00Z') }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 404 for an unknown event', async () => {
      await expect(service.update(UNKNOWN_ID, { name: 'X' })).rejects.toMatchObject({
        statusCode: 404,
        code: 'EVENT_NOT_FOUND',
      });
    });

    it('rejects updating an event that has already started (409 EVENT_STARTED)', async () => {
      const created = await service.create(newEvent());
      const afterStartService = new EventService(
        repository,
        () => new Date('2030-06-01T19:00:00Z'),
      );

      await expect(
        afterStartService.update(created.id, { name: 'Late Rename' }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'EVENT_STARTED',
      });
    });
  });

  describe('delete', () => {
    it('deletes an event without bookings', async () => {
      const created = await service.create(newEvent());

      await service.delete(created.id);

      await expect(repository.findById(created.id)).resolves.toBeNull();
    });

    it('refuses to delete an event that has bookings (409 EVENT_HAS_BOOKINGS)', async () => {
      const created = await service.create(newEvent());
      repository.setBookingCount(created.id, 1);

      await expect(service.delete(created.id)).rejects.toMatchObject({
        statusCode: 409,
        code: 'EVENT_HAS_BOOKINGS',
      });
      await expect(repository.findById(created.id)).resolves.not.toBeNull();
    });

    it('throws 404 for an unknown event', async () => {
      await expect(service.delete(UNKNOWN_ID)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('list', () => {
    it('hides past events by default by asking only for events starting after now', async () => {
      await service.list({ page: 1, limit: 10, includePast: false });

      expect(repository.lastSearchCriteria).toMatchObject({ startsAfter: NOW, skip: 0, take: 10 });
    });

    it('does not restrict the start date when includePast is true', async () => {
      await service.list({ page: 1, limit: 10, includePast: true });

      expect(repository.lastSearchCriteria?.startsAfter).toBeUndefined();
    });

    it('passes search filters through and computes pagination metadata', async () => {
      for (let i = 1; i <= 5; i += 1) {
        await service.create(newEvent({ eventCode: `EVT-00${i}` }));
      }

      const result = await service.list({
        page: 2,
        limit: 2,
        includePast: false,
        name: 'rock',
        minPrice: 100,
      });

      expect(repository.lastSearchCriteria).toMatchObject({
        name: 'rock',
        minPrice: 100,
        skip: 2,
        take: 2,
      });
      expect(result.data).toHaveLength(2);
      expect(result.pagination).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });
    });
  });
});

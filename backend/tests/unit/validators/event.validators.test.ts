import {
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../../../src/validators/event.validators';

const validEvent = {
  eventCode: 'EVT-001',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  description: 'A live rock concert',
  eventDateTime: '2030-01-01T18:00:00.000Z',
  ticketPrice: 499.99,
  totalSeats: 100,
};

describe('createEventSchema', () => {
  it('accepts a valid event and converts the date string to a Date', () => {
    const parsed = createEventSchema.parse(validEvent);

    expect(parsed.eventDateTime).toEqual(new Date('2030-01-01T18:00:00.000Z'));
    expect(parsed.ticketPrice).toBe(499.99);
  });

  it('normalises the event code to trimmed upper case', () => {
    expect(createEventSchema.parse({ ...validEvent, eventCode: '  evt-001 ' }).eventCode).toBe(
      'EVT-001',
    );
  });

  it('accepts a free event (price 0)', () => {
    expect(createEventSchema.safeParse({ ...validEvent, ticketPrice: 0 }).success).toBe(true);
  });

  it.each([
    ['an event code with spaces', { eventCode: 'EVT 001' }, 'eventCode'],
    ['a too-short event code', { eventCode: 'E1' }, 'eventCode'],
    ['an empty name', { name: '  ' }, 'name'],
    ['a missing venue', { venue: undefined }, 'venue'],
    ['an empty category', { category: '' }, 'category'],
    ['an invalid date', { eventDateTime: 'next friday' }, 'eventDateTime'],
    ['a date without a timezone', { eventDateTime: '2030-01-01T18:00:00' }, 'eventDateTime'],
    ['a negative price', { ticketPrice: -1 }, 'ticketPrice'],
    ['a price with more than 2 decimals', { ticketPrice: 10.999 }, 'ticketPrice'],
    ['a price sent as a string', { ticketPrice: '499.99' }, 'ticketPrice'],
    ['zero seats', { totalSeats: 0 }, 'totalSeats'],
    ['fractional seats', { totalSeats: 10.5 }, 'totalSeats'],
  ])('rejects %s', (_case, override, field) => {
    const result = createEventSchema.safeParse({ ...validEvent, ...override });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });

  it('rejects availableSeats because it is always derived from totalSeats', () => {
    expect(createEventSchema.safeParse({ ...validEvent, availableSeats: 5 }).success).toBe(false);
  });
});

describe('updateEventSchema', () => {
  it('accepts a partial update', () => {
    expect(updateEventSchema.parse({ name: 'New Name' })).toEqual({ name: 'New Name' });
  });

  it('rejects an empty update', () => {
    expect(updateEventSchema.safeParse({}).success).toBe(false);
  });

  it.each([['totalSeats'], ['availableSeats']])(
    'rejects %s because seats change only through add-seats',
    (field) => {
      expect(updateEventSchema.safeParse({ name: 'X', [field]: 50 }).success).toBe(false);
    },
  );

  it('applies the same field rules as creation', () => {
    expect(updateEventSchema.safeParse({ ticketPrice: -5 }).success).toBe(false);
  });
});

describe('listEventsQuerySchema', () => {
  it('applies pagination defaults and hides past events by default', () => {
    expect(listEventsQuerySchema.parse({})).toEqual({ page: 1, limit: 10, includePast: false });
  });

  it('converts query-string values to numbers and booleans', () => {
    expect(listEventsQuerySchema.parse({ page: '2', limit: '25', includePast: 'true' })).toEqual({
      page: 2,
      limit: 25,
      includePast: true,
    });
  });

  it('treats includePast=false as false (not as a truthy non-empty string)', () => {
    expect(listEventsQuerySchema.parse({ includePast: 'false' }).includePast).toBe(false);
  });

  it.each([
    ['page 0', { page: '0' }],
    ['a limit above 100', { limit: '101' }],
    ['a non-numeric page', { page: 'abc' }],
    ['an invalid includePast', { includePast: 'yes' }],
  ])('rejects %s', (_case, query) => {
    expect(listEventsQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('searchEventsQuerySchema', () => {
  it('parses all filters', () => {
    const parsed = searchEventsQuerySchema.parse({
      name: ' rock ',
      venue: 'arena',
      category: 'music',
      from: '2030-01-01T00:00:00Z',
      to: '2030-12-31T23:59:59Z',
      minPrice: '100',
      maxPrice: '500.50',
    });

    expect(parsed).toMatchObject({
      name: 'rock',
      venue: 'arena',
      category: 'music',
      from: new Date('2030-01-01T00:00:00Z'),
      to: new Date('2030-12-31T23:59:59Z'),
      minPrice: 100,
      maxPrice: 500.5,
      page: 1,
      limit: 10,
    });
  });

  it('rejects a date range where from is after to', () => {
    const result = searchEventsQuerySchema.safeParse({
      from: '2030-12-31T00:00:00Z',
      to: '2030-01-01T00:00:00Z',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['from']);
  });

  it('rejects a price range where minPrice is above maxPrice', () => {
    const result = searchEventsQuerySchema.safeParse({ minPrice: '500', maxPrice: '100' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['minPrice']);
  });

  it('rejects a negative minPrice', () => {
    expect(searchEventsQuerySchema.safeParse({ minPrice: '-1' }).success).toBe(false);
  });
});

describe('eventIdParamSchema', () => {
  it('accepts a UUID', () => {
    expect(
      eventIdParamSchema.safeParse({ id: '6f605ac0-1289-4d06-8a1b-86b118a30e37' }).success,
    ).toBe(true);
  });

  it('rejects a malformed id', () => {
    expect(eventIdParamSchema.safeParse({ id: '123' }).success).toBe(false);
  });
});

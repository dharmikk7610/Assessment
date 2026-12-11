import { bookTicketsSchema } from '../../../src/validators/booking.validators';

describe('bookTicketsSchema', () => {
  it.each([[1], [4], [1_000_000]])('accepts %i tickets', (tickets) => {
    expect(bookTicketsSchema.parse({ tickets })).toEqual({ tickets });
  });

  it.each([
    ['zero', 0],
    ['a negative number', -1],
    ['a fraction', 2.5],
    ['a numeric string', '2'],
    ['null', null],
    ['more than 1,000,000 (beyond what the INT column and any venue can hold)', 1_000_001],
    ['a number too large for a 32-bit integer', 9_999_999_999],
  ])('rejects %s', (_case, tickets) => {
    const result = bookTicketsSchema.safeParse({ tickets });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['tickets']);
  });

  it('rejects a missing tickets field', () => {
    expect(bookTicketsSchema.safeParse({}).success).toBe(false);
  });

  it('rejects unexpected fields such as a client-supplied price', () => {
    expect(bookTicketsSchema.safeParse({ tickets: 1, totalPrice: '0.01' }).success).toBe(false);
  });
});

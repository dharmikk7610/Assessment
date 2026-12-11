import { addSeatsSchema } from '../../../src/validators/event.validators';

describe('addSeatsSchema', () => {
  it.each([[1], [50], [1_000_000]])('accepts %i seats', (seats) => {
    expect(addSeatsSchema.parse({ seats })).toEqual({ seats });
  });

  it.each([
    ['zero', 0],
    ['a negative number', -5],
    ['a fraction', 2.5],
    ['a numeric string', '5'],
    ['more than 1,000,000', 1_000_001],
  ])('rejects %s', (_case, seats) => {
    const result = addSeatsSchema.safeParse({ seats });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['seats']);
  });

  it('rejects a missing seats field and unknown fields', () => {
    expect(addSeatsSchema.safeParse({}).success).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: 5, availableSeats: 999 }).success).toBe(false);
  });
});

import {
  bookingIdParamSchema,
  myBookingsQuerySchema,
} from '../../../src/validators/booking.validators';

describe('myBookingsQuerySchema', () => {
  it('applies pagination defaults', () => {
    expect(myBookingsQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
  });

  it('converts query-string numbers', () => {
    expect(myBookingsQuerySchema.parse({ page: '3', limit: '5' })).toEqual({ page: 3, limit: 5 });
  });

  it.each([[{ page: '0' }], [{ limit: '101' }], [{ page: 'x' }]])('rejects %p', (query) => {
    expect(myBookingsQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('bookingIdParamSchema', () => {
  it('accepts a UUID and rejects anything else', () => {
    expect(
      bookingIdParamSchema.safeParse({ id: '6f605ac0-1289-4d06-8a1b-86b118a30e37' }).success,
    ).toBe(true);
    expect(bookingIdParamSchema.safeParse({ id: '42' }).success).toBe(false);
  });
});

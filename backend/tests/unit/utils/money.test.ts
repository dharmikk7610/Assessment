import { calculateTotalPrice } from '../../../src/utils/money';

describe('calculateTotalPrice', () => {
  it('multiplies an exact 2-decimal price without floating-point error', () => {
    // In plain JavaScript, 499.99 * 3 === 1499.9699999999998
    expect(calculateTotalPrice('499.99', 3)).toBe('1499.97');
  });

  it.each([
    ['0.10', 3, '0.30'],
    ['0.00', 5, '0.00'],
    ['500.00', 1, '500.00'],
    ['19.99', 10, '199.90'],
    ['1.05', 7, '7.35'],
  ])('%s x %i = %s', (unitPrice, tickets, expected) => {
    expect(calculateTotalPrice(unitPrice, tickets)).toBe(expected);
  });

  it('stays exact for very large totals', () => {
    expect(calculateTotalPrice('99999999.99', 99)).toBe('9899999999.01');
  });

  it.each([['12.345'], ['abc'], ['-1.00'], ['']])(
    'rejects a malformed unit price %p',
    (unitPrice) => {
      expect(() => calculateTotalPrice(unitPrice, 1)).toThrow();
    },
  );

  it('rejects a non-positive or fractional ticket count', () => {
    expect(() => calculateTotalPrice('10.00', 0)).toThrow();
    expect(() => calculateTotalPrice('10.00', 1.5)).toThrow();
  });
});

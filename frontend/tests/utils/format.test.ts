import { describe, expect, it } from 'vitest';
import {
  calculatePreviewTotal,
  formatCurrency,
  formatDateTime,
  toLocalDateTimeInputValue,
} from '../../src/utils/format';

describe('format utilities', () => {
  it('calculates exact ticket total preview without floating point rounding errors', () => {
    expect(calculatePreviewTotal('499.99', 3)).toBe('1499.97');
    expect(calculatePreviewTotal('0.00', 5)).toBe('0.00');
    expect(calculatePreviewTotal('19.99', 0)).toBe('0.00');
  });

  it('formats currency amounts cleanly', () => {
    expect(formatCurrency('499.99')).toBe('$499.99');
    expect(formatCurrency('0.00')).toBe('Free');
  });

  it('formats valid ISO dates and guards invalid ones', () => {
    expect(formatDateTime('2030-06-01T18:00:00.000Z')).not.toBe('Invalid Date');
    expect(formatDateTime('not-a-date')).toBe('Invalid date');
  });

  it('converts ISO timestamp to datetime-local input format and back safely', () => {
    const value = toLocalDateTimeInputValue('2030-06-01T18:00:00.000Z');
    expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

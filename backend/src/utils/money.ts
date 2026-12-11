const PRICE_FORMAT = /^(\d+)\.(\d{2})$/;

/** "499.99" -> 49999n. Works in integer cents so no floating-point rounding can occur. */
function toCents(price: string): bigint {
  const match = PRICE_FORMAT.exec(price);
  if (!match) {
    throw new Error(`Invalid price "${price}": expected a non-negative amount with 2 decimals`);
  }
  const [, units, cents] = match;
  return BigInt(units as string) * 100n + BigInt(cents as string);
}

/** 149997n -> "1499.97" */
function fromCents(cents: bigint): string {
  const units = cents / 100n;
  const remainder = (cents % 100n).toString().padStart(2, '0');
  return `${units}.${remainder}`;
}

/**
 * Exact total for a booking: unitPrice x tickets.
 * Comparable to BigDecimal.multiply in Java; plain JS numbers would give 1499.9699999999998.
 */
export function calculateTotalPrice(unitPrice: string, tickets: number): string {
  if (!Number.isInteger(tickets) || tickets < 1) {
    throw new Error(`Invalid ticket count ${tickets}`);
  }
  return fromCents(toCents(unitPrice) * BigInt(tickets));
}

const PRICE_FORMAT = /^(\d+)\.(\d{2})$/;

export function calculatePreviewTotal(unitPrice: string, tickets: number): string {
  if (!Number.isInteger(tickets) || tickets < 1) {
    return '0.00';
  }
  const match = PRICE_FORMAT.exec(unitPrice.trim());
  if (!match) {
    return '0.00';
  }
  const [, units, cents] = match;
  const totalCents = (BigInt(units) * 100n + BigInt(cents)) * BigInt(tickets);
  const whole = totalCents / 100n;
  const remainder = (totalCents % 100n).toString().padStart(2, '0');
  return `${whole}.${remainder}`;
}

export function formatCurrency(amount: string): string {
  if (amount === '0.00' || Number(amount) === 0) {
    return 'Free';
  }
  return `$${amount}`;
}

export function formatMoney(amount: string): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return `$${amount}`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function toLocalDateTimeInputValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

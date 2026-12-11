const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EVENT_CODE_REGEX = /^[A-Z0-9-]{3,30}$/;

export type FieldErrors = Record<string, string>;

export function validateRegistrationForm(input: {
  name: string;
  email: string;
  password: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();

  if (!name) {
    errors.name = 'Name is required.';
  } else if (name.length > 100) {
    errors.name = 'Name must be at most 100 characters.';
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const password = input.password;
  if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = 'Password must be at most 72 bytes.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must contain at least one letter and one digit.';
  }

  return errors;
}

export function validateLoginForm(input: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  const email = input.email.trim();

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!input.password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export function validateTicketCount(rawValue: string, availableSeats: number): string | null {
  if (!rawValue.trim()) {
    return 'Please enter the number of tickets.';
  }
  const num = Number(rawValue);
  if (!Number.isInteger(num) || num < 1) {
    return 'Ticket quantity must be a whole number of at least 1.';
  }
  if (num > availableSeats) {
    return `Only ${availableSeats} seat(s) are currently available.`;
  }
  return null;
}

export interface EventFormValues {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  eventDateTime: string;
  ticketPrice: string;
  totalSeats: string;
}

export function validateEventForm(values: EventFormValues, isEditing: boolean): FieldErrors {
  const errors: FieldErrors = {};
  const code = values.eventCode.trim().toUpperCase();

  if (!EVENT_CODE_REGEX.test(code)) {
    errors.eventCode = 'Event code must be 3-30 letters, digits, or hyphens.';
  }
  if (!values.name.trim()) errors.name = 'Event name is required.';
  if (!values.venue.trim()) errors.venue = 'Venue is required.';
  if (!values.category.trim()) errors.category = 'Category is required.';
  if (!values.description.trim()) errors.description = 'Description is required.';

  if (!values.eventDateTime) {
    errors.eventDateTime = 'Event date and time is required.';
  } else {
    const parsedDate = new Date(values.eventDateTime);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      errors.eventDateTime = 'Event date and time must be in the future.';
    }
  }

  const price = Number(values.ticketPrice);
  if (
    values.ticketPrice.trim() === '' ||
    Number.isNaN(price) ||
    price < 0 ||
    Math.abs(price * 100 - Math.round(price * 100)) >= 1e-6
  ) {
    errors.ticketPrice = 'Ticket price must be a non-negative amount with at most 2 decimals.';
  }

  if (!isEditing) {
    const seats = Number(values.totalSeats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 1_000_000) {
      errors.totalSeats = 'Total seats must be a whole number between 1 and 1,000,000.';
    }
  }

  return errors;
}

import { z } from 'zod';
import { paginationFields, uuidParamSchema } from './common.validators';

const MAX_PRICE = 99_999_999.99; // fits DECIMAL(10,2)
/** Upper bound for an event's total seats; keeps values well inside PostgreSQL's INT range. */
export const MAX_SEATS = 1_000_000;

/** True when the number has at most two decimal places (tolerates float noise like 0.1 + 0.2). */
const hasAtMostTwoDecimals = (value: number) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const requiredText = (field: string, max: number) =>
  z
    .string({ error: `${field} is required` })
    .trim()
    .min(1, `${field} is required`)
    .max(max, `${field} must be at most ${max} characters`);

/** ISO-8601 with an explicit timezone ("Z" or "+05:30"); ambiguous local times are rejected. */
const isoDateTime = (field: string) =>
  z.iso
    .datetime({ offset: true, error: `${field} must be an ISO-8601 date-time with a timezone` })
    .transform((value) => new Date(value));

const eventFields = {
  eventCode: z
    .string({ error: 'eventCode is required' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,30}$/, 'eventCode must be 3-30 letters, digits or hyphens'),
  name: requiredText('name', 150),
  venue: requiredText('venue', 150),
  category: requiredText('category', 50),
  description: requiredText('description', 5000),
  eventDateTime: isoDateTime('eventDateTime'),
  ticketPrice: z
    .number({ error: 'ticketPrice must be a number' })
    .nonnegative('ticketPrice cannot be negative')
    .max(MAX_PRICE, 'ticketPrice is too large')
    .refine(hasAtMostTwoDecimals, 'ticketPrice can have at most 2 decimal places'),
  totalSeats: z
    .number({ error: 'totalSeats must be a number' })
    .int('totalSeats must be a whole number')
    .positive('totalSeats must be at least 1')
    .max(MAX_SEATS, `totalSeats must be at most ${MAX_SEATS}`),
};

/**
 * strictObject rejects unknown keys (e.g. availableSeats) instead of silently dropping them,
 * so an admin gets a clear 400 rather than a confusing no-op.
 */
export const createEventSchema = z.strictObject(eventFields);

/** Partial update. Seats are deliberately excluded: they change only via add-seats. */
const { totalSeats: _seatsAreManagedSeparately, ...updatableFields } = eventFields;
export const updateEventSchema = z
  .strictObject(updatableFields)
  .partial()
  .refine((update) => Object.keys(update).length > 0, 'At least one field must be provided');

const eventPaginationFields = {
  ...paginationFields,
  // z.coerce.boolean() would turn the string "false" into true, so map the two strings explicitly
  includePast: z
    .enum(['true', 'false'], { error: 'includePast must be true or false' })
    .default('false')
    .transform((value) => value === 'true'),
};

export const listEventsQuerySchema = z.object(eventPaginationFields);

const optionalText = (max: number) => z.string().trim().min(1).max(max).optional();
const optionalPrice = (field: string) =>
  z.coerce.number().nonnegative(`${field} cannot be negative`).optional();

export const searchEventsQuerySchema = z
  .object({
    ...eventPaginationFields,
    name: optionalText(150),
    venue: optionalText(150),
    category: optionalText(50),
    from: isoDateTime('from').optional(),
    to: isoDateTime('to').optional(),
    minPrice: optionalPrice('minPrice'),
    maxPrice: optionalPrice('maxPrice'),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'from must be before or equal to to',
    path: ['from'],
  })
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    { message: 'minPrice must be less than or equal to maxPrice', path: ['minPrice'] },
  );

export const eventIdParamSchema = uuidParamSchema;

/** Admin seat top-up. strictObject: availableSeats/totalSeats can never be set directly. */
export const addSeatsSchema = z.strictObject({
  seats: z
    .number({ error: 'seats must be a number' })
    .int('seats must be a whole number')
    .min(1, 'seats must be at least 1')
    .max(MAX_SEATS, `seats must be at most ${MAX_SEATS}`),
});

export type AddSeatsInput = z.output<typeof addSeatsSchema>;

export type CreateEventInput = z.output<typeof createEventSchema>;
export type UpdateEventInput = z.output<typeof updateEventSchema>;
export type ListEventsQuery = z.output<typeof listEventsQuerySchema>;
export type SearchEventsQuery = z.output<typeof searchEventsQuerySchema>;

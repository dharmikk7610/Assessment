import { z } from 'zod';
import { paginationFields, uuidParamSchema } from './common.validators';

/** Same ceiling as an event's totalSeats; also keeps the value inside PostgreSQL's INT range. */
const MAX_TICKETS = 1_000_000;

/** strictObject: a client can never send its own price or status. */
export const bookTicketsSchema = z.strictObject({
  tickets: z
    .number({ error: 'tickets must be a number' })
    .int('tickets must be a whole number')
    .min(1, 'tickets must be at least 1')
    .max(MAX_TICKETS, `tickets must be at most ${MAX_TICKETS}`),
});

export const myBookingsQuerySchema = z.object(paginationFields);

export const bookingIdParamSchema = uuidParamSchema;

export type BookTicketsInput = z.output<typeof bookTicketsSchema>;
export type MyBookingsQuery = z.output<typeof myBookingsQuerySchema>;

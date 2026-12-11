import { z } from 'zod';
import { paginationFields, uuidParamSchema } from './common.validators';

const optionalSearch = z.string().trim().min(1).max(150).optional();
const isoDateTime = (field: string) =>
  z.iso
    .datetime({ offset: true, error: `${field} must be an ISO-8601 date-time with a timezone` })
    .transform((value) => new Date(value));

export const adminUsersQuerySchema = z.object({
  ...paginationFields,
  q: optionalSearch,
  role: z.enum(['USER', 'ADMIN']).optional(),
});

export const adminEventsQuerySchema = z.object({
  ...paginationFields,
  q: optionalSearch,
  category: z.string().trim().min(1).max(50).optional(),
  status: z.enum(['all', 'upcoming', 'past', 'sold_out']).default('all'),
});

export const adminBookingsQuerySchema = z
  .object({
    ...paginationFields,
    q: optionalSearch,
    status: z.enum(['CONFIRMED', 'CANCELLED']).optional(),
    eventId: z.uuid('eventId must be a valid UUID').optional(),
    from: isoDateTime('from').optional(),
    to: isoDateTime('to').optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'from must be before or equal to to',
    path: ['from'],
  });

export const adminActivityLogsQuerySchema = z
  .object({
    ...paginationFields,
    action: z
      .enum([
        'LOGIN_SUCCESS',
        'LOGIN_FAILED',
        'USER_REGISTERED',
        'EVENT_CREATED',
        'EVENT_UPDATED',
        'EVENT_DELETED',
        'SEATS_ADDED',
        'BOOKING_CREATED',
        'BOOKING_CANCELLED',
      ])
      .optional(),
    entityType: z.enum(['AUTH', 'USER', 'EVENT', 'BOOKING']).optional(),
    actorId: z.uuid('actorId must be a valid UUID').optional(),
    from: isoDateTime('from').optional(),
    to: isoDateTime('to').optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'from must be before or equal to to',
    path: ['from'],
  });

export const adminIdParamSchema = uuidParamSchema;
export const adminPaginationQuerySchema = z.object({ ...paginationFields });

export type AdminPaginationQuery = z.output<typeof adminPaginationQuerySchema>;
export type AdminUsersQuery = z.output<typeof adminUsersQuerySchema>;
export type AdminEventsQuery = z.output<typeof adminEventsQuerySchema>;
export type AdminBookingsQuery = z.output<typeof adminBookingsQuerySchema>;
export type AdminActivityLogsQuery = z.output<typeof adminActivityLogsQuerySchema>;

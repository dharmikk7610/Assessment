import { z } from 'zod';

/** Shared query-string pagination rules (?page=2&limit=20). */
export const paginationFields = {
  page: z.coerce.number().int().min(1, 'page must be at least 1').default(1),
  limit: z.coerce.number().int().min(1).max(100, 'limit must be at most 100').default(10),
};

/** Route parameter ":id" that must be a UUID. */
export const uuidParamSchema = z.object({ id: z.uuid('id must be a valid UUID') });

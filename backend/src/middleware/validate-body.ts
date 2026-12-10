import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/app-error';

/**
 * Validates and normalises req.body with a Zod schema before the controller runs
 * (like @Valid @RequestBody). On success req.body is replaced by the parsed value, so
 * controllers only ever see trimmed, typed data with unknown fields removed.
 */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(
        new ValidationError(
          result.error.issues.map((issue) => ({
            field: issue.path.join('.') || '(body)',
            message: issue.message,
          })),
        ),
      );
      return;
    }

    req.body = result.data;
    next();
  };
}

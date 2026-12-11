import type { RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/app-error';

function toValidationError(error: z.ZodError): ValidationError {
  return new ValidationError(
    error.issues.map((issue) => ({
      field: issue.path.join('.') || '(root)',
      message: issue.message,
    })),
  );
}

/**
 * Validates and normalises req.body (like @Valid @RequestBody). On success req.body is
 * replaced by the parsed value: trimmed, typed, unknown fields handled by the schema.
 */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Validates the query string. Express 5 makes req.query read-only, so the parsed,
 * typed result is stored on res.locals.query for the controller to read.
 */
export function validateQuery(schema: z.ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    res.locals['query'] = result.data;
    next();
  };
}

/** Returns the query object validated by `validateQuery`. */
export function getValidatedQuery<T>(res: Response): T {
  return res.locals['query'] as T;
}

/** Validates route parameters such as :id (like @PathVariable with a constraint). */
export function validateParams(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    next();
  };
}

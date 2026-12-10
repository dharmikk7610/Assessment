import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { AppError, NotFoundError } from '../errors/app-error';
import { Prisma } from '../generated/prisma/client';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function isJsonParseError(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    (error as SyntaxError & { type?: string }).type === 'entity.parse.failed'
  );
}

/** Catches requests that matched no route (registered after all routers). */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`, 'ROUTE_NOT_FOUND'));
};

/**
 * Central error handler — the Express equivalent of a Spring @ControllerAdvice.
 * Express recognises it as an error handler because it declares four parameters.
 * Expected errors become clean JSON responses; anything unexpected is logged in full
 * but the client only ever sees a generic message.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    let status = 500;
    let body: ErrorBody = {
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    };

    if (error instanceof AppError) {
      status = error.statusCode;
      body = {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined && { details: error.details }),
        },
      };
    } else if (isJsonParseError(error)) {
      status = 400;
      body = { error: { code: 'INVALID_JSON', message: 'Request body contains invalid JSON' } };
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      // Fallback for races that slip past a service-level uniqueness pre-check
      status = 409;
      body = {
        error: { code: 'CONFLICT', message: 'A record with the same unique value already exists' },
      };
    }

    if (status >= 500) {
      logger.error({ err: error }, 'Unhandled error');
    }

    res.status(status).json(body);
  };
}

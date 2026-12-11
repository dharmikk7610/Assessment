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

function mapPrismaError(error: Prisma.PrismaClientKnownRequestError): {
  status: number;
  body: ErrorBody;
} | null {
  switch (error.code) {
    case 'P2002':
      return {
        status: 409,
        body: {
          error: {
            code: 'CONFLICT',
            message: 'A record with the same unique value already exists',
          },
        },
      };
    case 'P2003':
      return {
        status: 409,
        body: {
          error: { code: 'CONFLICT', message: 'Operation conflicts with related records' },
        },
      };
    case 'P2025':
      return {
        status: 404,
        body: {
          error: { code: 'NOT_FOUND', message: 'Requested resource was not found' },
        },
      };
    default:
      return null;
  }
}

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
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = mapPrismaError(error);
      if (mapped) {
        status = mapped.status;
        body = mapped.body;
      }
    }

    if (status >= 500) {
      logger.error({ err: error }, 'Unhandled error');
    }

    res.status(status).json(body);
  };
}

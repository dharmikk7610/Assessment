import type { Request, Response } from 'express';
import type { Logger } from 'pino';
import { Prisma } from '../../../src/generated/prisma/client';
import { ConflictError, ValidationError } from '../../../src/errors/app-error';
import { errorHandler } from '../../../src/middleware/error-handler';

function createResponse() {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('errorHandler', () => {
  const logger = { error: jest.fn(), warn: jest.fn() } as unknown as Logger;
  const handle = errorHandler(logger);
  const req = {} as Request;

  const run = (error: unknown) => {
    const res = createResponse();
    handle(error, req, res as unknown as Response, jest.fn());
    return res;
  };

  it('maps an AppError to its status code and error body', () => {
    const res = run(new ConflictError('EMAIL_TAKEN', 'An account with this email already exists'));

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' },
    });
  });

  it('includes field details for validation errors', () => {
    const res = run(new ValidationError([{ field: 'email', message: 'Email is invalid' }]));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: [{ field: 'email', message: 'Email is invalid' }],
      },
    });
  });

  it('maps malformed JSON bodies to 400 INVALID_JSON', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
    });

    const res = run(parseError);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INVALID_JSON', message: 'Request body contains invalid JSON' },
    });
  });

  it('maps a Prisma unique-constraint violation (P2002) to 409 as a race-condition fallback', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    });

    const res = run(prismaError);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'CONFLICT', message: 'A record with the same unique value already exists' },
    });
  });

  it('maps a Prisma foreign-key constraint violation (P2003) to 409 CONFLICT', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
      code: 'P2003',
      clientVersion: 'test',
    });

    const res = run(prismaError);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'CONFLICT',
        message: 'Operation conflicts with related records',
      },
    });
  });

  it('maps a Prisma record-not-found error (P2025) to 404 NOT_FOUND', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025',
      clientVersion: 'test',
    });

    const res = run(prismaError);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'NOT_FOUND', message: 'Requested resource was not found' },
    });
  });

  it('hides internal details of unexpected errors behind a generic 500 and logs them', () => {
    const res = run(new Error('connection string postgres://secret@db leaked'));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
    expect(logger.error).toHaveBeenCalled();
  });
});

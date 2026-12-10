import type { Request, Response } from 'express';
import { authenticate } from '../../../src/middleware/authenticate';
import { authorize } from '../../../src/middleware/authorize';
import { JwtTokenService } from '../../../src/services/token.service';

const tokens = new JwtTokenService('middleware-test-secret-at-least-32-chars', '1h');

const requestWith = (headers: Record<string, string> = {}, user?: Request['user']) =>
  ({ headers, user }) as unknown as Request;

const response = {} as Response;

describe('authenticate middleware', () => {
  const middleware = authenticate(tokens);

  it('attaches the user from a valid Bearer token and continues', () => {
    const token = tokens.sign({ id: 'user-1', role: 'USER' });
    const req = requestWith({ authorization: `Bearer ${token}` });
    const next = jest.fn();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: 'user-1', role: 'USER' });
  });

  it.each([
    ['no Authorization header', {}, 'UNAUTHORIZED'],
    ['a non-Bearer scheme', { authorization: 'Basic dXNlcjpwYXNz' }, 'UNAUTHORIZED'],
    ['an empty Bearer token', { authorization: 'Bearer ' }, 'UNAUTHORIZED'],
    ['an invalid token', { authorization: 'Bearer not.a.jwt' }, 'INVALID_TOKEN'],
  ])('rejects a request with %s as 401', (_case, headers, code) => {
    const req = requestWith(headers);
    const next = jest.fn();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401, code }));
    expect(req.user).toBeUndefined();
  });
});

describe('authorize middleware', () => {
  it('lets an ADMIN through an admin-only route', () => {
    const next = jest.fn();

    authorize('ADMIN')(requestWith({}, { id: 'a-1', role: 'ADMIN' }), response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('blocks a USER from an admin-only route with 403', () => {
    const next = jest.fn();

    authorize('ADMIN')(requestWith({}, { id: 'u-1', role: 'USER' }), response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN' }),
    );
  });

  it('allows any of several permitted roles', () => {
    const next = jest.fn();

    authorize('USER', 'ADMIN')(requestWith({}, { id: 'u-1', role: 'USER' }), response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('responds 401 when used without authenticate (no user on the request)', () => {
    const next = jest.fn();

    authorize('ADMIN')(requestWith(), response, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });
});

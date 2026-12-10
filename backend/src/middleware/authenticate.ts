import type { RequestHandler } from 'express';
import '../types/express';
import { UnauthorizedError } from '../errors/app-error';
import type { TokenService } from '../services/token.service';

/**
 * Requires a valid "Authorization: Bearer <jwt>" header and attaches the caller's
 * identity to req.user. Comparable to a Spring Security OncePerRequestFilter.
 */
export function authenticate(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');

    if (scheme !== 'Bearer' || !token) {
      next(new UnauthorizedError());
      return;
    }

    try {
      req.user = tokens.verify(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

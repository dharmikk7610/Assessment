import type { RequestHandler } from 'express';
import '../types/express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error';
import type { UserRole } from '../types/auth';

/**
 * Role check that must run after `authenticate`.
 * Comparable to @PreAuthorize("hasRole('ADMIN')") in Spring.
 */
export function authorize(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError());
      return;
    }
    next();
  };
}

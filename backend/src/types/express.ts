import type { AuthenticatedUser } from './auth';

/**
 * Declaration merging: adds a typed `user` property to Express's Request interface.
 * Set by the authenticate middleware; read by authorize and the controllers.
 */
declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

export {};

export type UserRole = 'USER' | 'ADMIN';

/** Identity of the caller, attached to the request by the authenticate middleware. */
export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}

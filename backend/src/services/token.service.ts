import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { UnauthorizedError } from '../errors/app-error';
import type { AuthenticatedUser } from '../types/auth';

export interface TokenService {
  sign(user: AuthenticatedUser): string;
  /** Returns the authenticated identity or throws UnauthorizedError (code INVALID_TOKEN). */
  verify(token: string): AuthenticatedUser;
}

/** Only HS256 is accepted, which blocks "alg: none" and algorithm-confusion attacks. */
const ALGORITHM = 'HS256';

/** Claims are re-validated after the signature check; a valid signature alone is not enough. */
const claimsSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(['USER', 'ADMIN']),
});

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  sign(user: AuthenticatedUser): string {
    // iat comes from the injected clock, so expiry is computed relative to it (testable)
    return jwt.sign({ role: user.role, iat: this.nowInSeconds() }, this.secret, {
      subject: user.id,
      expiresIn: this.expiresIn as SignOptions['expiresIn'],
      algorithm: ALGORITHM,
    });
  }

  verify(token: string): AuthenticatedUser {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: [ALGORITHM],
        clockTimestamp: this.nowInSeconds(),
      });
      const claims = claimsSchema.parse(decoded);
      return { id: claims.sub, role: claims.role };
    } catch {
      throw new UnauthorizedError('Invalid or expired token', 'INVALID_TOKEN');
    }
  }

  private nowInSeconds(): number {
    return Math.floor(this.now().getTime() / 1000);
  }
}

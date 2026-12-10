import { ConflictError, UnauthorizedError } from '../errors/app-error';
import type { UserRecord, UserRepository } from '../repositories/user.repository';
import type { UserRole } from '../types/auth';
import type { PasswordHasher } from '../utils/password';
import type { LoginInput, RegisterInput } from '../validators/auth.validators';
import type { TokenService } from './token.service';

/** What the API is allowed to reveal about a user — never the password hash. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface LoginResult {
  token: string;
  user: PublicUser;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Registration and login rules. Dependencies arrive through the constructor
 * (constructor injection, as in Spring) and are wired up in app/server setup.
 */
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<PublicUser> {
    const existing = await this.users.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('EMAIL_TAKEN', 'An account with this email already exists');
    }

    const user = await this.users.create({
      name: input.name,
      email: input.email,
      passwordHash: await this.passwords.hash(input.password),
    });
    return toPublicUser(user);
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const user = await this.users.findByEmail(input.email);
    const passwordMatches = user
      ? await this.passwords.verify(input.password, user.password)
      : false;

    // One error for both "unknown email" and "wrong password" prevents account enumeration
    if (!user || !passwordMatches) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    return {
      token: this.tokens.sign({ id: user.id, role: user.role }),
      user: toPublicUser(user),
    };
  }
}

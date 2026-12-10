import { ConflictError, UnauthorizedError } from '../../../src/errors/app-error';
import { AuthService } from '../../../src/services/auth.service';
import { JwtTokenService } from '../../../src/services/token.service';
import { createPasswordHasher } from '../../../src/utils/password';
import { InMemoryUserRepository } from '../../helpers/in-memory-user-repository';

const registration = { name: 'Asha Patel', email: 'asha@example.com', password: 'secret123' };

describe('AuthService', () => {
  let users: InMemoryUserRepository;
  let tokens: JwtTokenService;
  let auth: AuthService;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    tokens = new JwtTokenService('unit-test-secret-at-least-32-characters', '1h');
    auth = new AuthService(users, createPasswordHasher(4), tokens);
  });

  describe('register', () => {
    it('creates a USER account and returns it without the password', async () => {
      const user = await auth.register(registration);

      expect(user).toEqual({
        id: expect.any(String),
        name: 'Asha Patel',
        email: 'asha@example.com',
        role: 'USER',
        createdAt: expect.any(Date),
      });
      expect(user).not.toHaveProperty('password');
    });

    it('stores a bcrypt hash instead of the plain-text password', async () => {
      await auth.register(registration);

      const [stored] = users.all();
      expect(stored?.password).not.toBe('secret123');
      expect(stored?.password).toMatch(/^\$2[aby]\$/);
    });

    it('rejects an email that is already registered', async () => {
      await auth.register(registration);

      await expect(auth.register({ ...registration, name: 'Someone Else' })).rejects.toMatchObject(
        new ConflictError('EMAIL_TAKEN', 'An account with this email already exists'),
      );
      expect(users.all()).toHaveLength(1);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await auth.register(registration);
    });

    it('returns a JWT and the public user for valid credentials', async () => {
      const result = await auth.login({ email: 'asha@example.com', password: 'secret123' });

      expect(result.user).toMatchObject({ email: 'asha@example.com', role: 'USER' });
      expect(result.user).not.toHaveProperty('password');
      expect(tokens.verify(result.token)).toEqual({ id: result.user.id, role: 'USER' });
    });

    it('rejects a wrong password', async () => {
      await expect(
        auth.login({ email: 'asha@example.com', password: 'wrong-pass1' }),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('gives the same error for an unknown email so accounts cannot be enumerated', async () => {
      const wrongPassword = auth
        .login({ email: 'asha@example.com', password: 'wrong-pass1' })
        .catch((error: unknown) => error);
      const unknownEmail = auth
        .login({ email: 'nobody@example.com', password: 'secret123' })
        .catch((error: unknown) => error);

      const [first, second] = await Promise.all([wrongPassword, unknownEmail]);
      expect(first).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
      expect(second).toEqual(first);
    });
  });
});

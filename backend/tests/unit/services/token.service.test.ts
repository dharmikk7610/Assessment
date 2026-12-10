import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../../../src/errors/app-error';
import { JwtTokenService } from '../../../src/services/token.service';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
const START = new Date('2030-01-01T10:00:00Z');

/** A controllable clock: tests move time forward instead of sleeping. */
function createClock(initial: Date) {
  let now = initial;
  return {
    now: () => now,
    advanceSeconds: (seconds: number) => {
      now = new Date(now.getTime() + seconds * 1000);
    },
  };
}

const base64Url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('JwtTokenService', () => {
  let clock: ReturnType<typeof createClock>;
  let tokens: JwtTokenService;

  beforeEach(() => {
    clock = createClock(START);
    tokens = new JwtTokenService(SECRET, '1h', clock.now);
  });

  it('signs a token that verifies back to the same user id and role', () => {
    const token = tokens.sign({ id: 'user-1', role: 'ADMIN' });

    expect(tokens.verify(token)).toEqual({ id: 'user-1', role: 'ADMIN' });
  });

  it('accepts a token just before it expires', () => {
    const token = tokens.sign({ id: 'user-1', role: 'USER' });
    clock.advanceSeconds(3599);

    expect(tokens.verify(token)).toEqual({ id: 'user-1', role: 'USER' });
  });

  it('rejects an expired token', () => {
    const token = tokens.sign({ id: 'user-1', role: 'USER' });
    clock.advanceSeconds(3601);

    expect(() => tokens.verify(token)).toThrow(UnauthorizedError);
  });

  it('rejects a token signed with a different secret', () => {
    const forged = new JwtTokenService(
      'another-secret-that-is-also-32-chars-long!',
      '1h',
      clock.now,
    );
    const token = forged.sign({ id: 'user-1', role: 'ADMIN' });

    expect(() => tokens.verify(token)).toThrow(UnauthorizedError);
  });

  it('rejects a token whose payload was tampered with (USER -> ADMIN)', () => {
    const [header, , signature] = tokens.sign({ id: 'user-1', role: 'USER' }).split('.');
    const nowSeconds = Math.floor(START.getTime() / 1000);
    const tamperedPayload = base64Url({
      sub: 'user-1',
      role: 'ADMIN',
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    });

    expect(() => tokens.verify(`${header}.${tamperedPayload}.${signature}`)).toThrow(
      UnauthorizedError,
    );
  });

  it('rejects an unsigned token using the "none" algorithm', () => {
    const nowSeconds = Math.floor(START.getTime() / 1000);
    const unsigned = `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({
      sub: 'user-1',
      role: 'ADMIN',
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    })}.`;

    expect(() => tokens.verify(unsigned)).toThrow(UnauthorizedError);
  });

  it('rejects a correctly signed token carrying an unknown role', () => {
    const nowSeconds = Math.floor(START.getTime() / 1000);
    const token = jwt.sign({ role: 'SUPERUSER', iat: nowSeconds }, SECRET, {
      subject: 'user-1',
      expiresIn: '1h',
      algorithm: 'HS256',
    });

    expect(() => tokens.verify(token)).toThrow(UnauthorizedError);
  });

  it('rejects a malformed token with a stable error code', () => {
    expect(() => tokens.verify('not-a-jwt')).toThrow(
      expect.objectContaining({ statusCode: 401, code: 'INVALID_TOKEN' }),
    );
  });
});

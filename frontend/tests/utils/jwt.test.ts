import { describe, expect, it } from 'vitest';
import { getTokenExpirationMs, isTokenExpired } from '../../src/utils/jwt';

function makeToken(payload: object): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.signature`;
}

describe('jwt utilities', () => {
  it('extracts expiration timestamp in milliseconds', () => {
    const token = makeToken({ sub: 'user-1', role: 'USER', exp: 1_900_000_000 });

    expect(getTokenExpirationMs(token)).toBe(1_900_000_000_000);
  });

  it('returns null for malformed tokens or tokens without numeric exp', () => {
    expect(getTokenExpirationMs('not-a-jwt')).toBeNull();
    expect(getTokenExpirationMs(makeToken({ sub: 'user-1' }))).toBeNull();
  });

  it('treats tokens past exp (or malformed) as expired and future tokens as valid', () => {
    const now = 1_900_000_000_000;
    const valid = makeToken({ sub: 'user-1', exp: 1_900_000_060 });
    const expired = makeToken({ sub: 'user-1', exp: 1_899_999_999 });

    expect(isTokenExpired(valid, now)).toBe(false);
    expect(isTokenExpired(expired, now)).toBe(true);
    expect(isTokenExpired('bad-token', now)).toBe(true);
  });
});

import { loadEnv } from '../../../src/config/env';

const validSource = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5434/ticketing_test',
  JWT_SECRET: 'a'.repeat(32),
};

describe('loadEnv', () => {
  it('parses a valid environment and applies defaults', () => {
    const env = loadEnv(validSource);

    expect(env).toEqual({
      NODE_ENV: 'test',
      PORT: 4000,
      DATABASE_URL: validSource.DATABASE_URL,
      JWT_SECRET: validSource.JWT_SECRET,
      JWT_EXPIRES_IN: '1h',
      BCRYPT_SALT_ROUNDS: 10,
      CORS_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'info',
      TRUST_PROXY: false,
    });
  });

  it('coerces numeric variables from strings', () => {
    const env = loadEnv({ ...validSource, PORT: '8080', BCRYPT_SALT_ROUNDS: '12' });

    expect(env.PORT).toBe(8080);
    expect(env.BCRYPT_SALT_ROUNDS).toBe(12);
  });

  it('parses TRUST_PROXY hop count or boolean', () => {
    expect(loadEnv({ ...validSource, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(loadEnv({ ...validSource, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadEnv({ ...validSource, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
  });

  it('rejects an invalid JWT_EXPIRES_IN format', () => {
    expect(() => loadEnv({ ...validSource, JWT_EXPIRES_IN: '1hour' })).toThrow(/JWT_EXPIRES_IN/);
    expect(() => loadEnv({ ...validSource, JWT_EXPIRES_IN: '0h' })).toThrow(/JWT_EXPIRES_IN/);
  });

  it('throws a readable error when DATABASE_URL is missing', () => {
    const { DATABASE_URL: _omitted, ...withoutDbUrl } = validSource;

    expect(() => loadEnv(withoutDbUrl)).toThrow(/DATABASE_URL/);
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    expect(() => loadEnv({ ...validSource, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects an invalid NODE_ENV', () => {
    expect(() => loadEnv({ ...validSource, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});

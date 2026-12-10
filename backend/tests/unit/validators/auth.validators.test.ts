import { loginSchema, registerSchema } from '../../../src/validators/auth.validators';

const validRegistration = {
  name: 'Asha Patel',
  email: 'asha@example.com',
  password: 'secret123',
};

describe('registerSchema', () => {
  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(validRegistration).success).toBe(true);
  });

  it('trims the name and normalises the email to lower case', () => {
    const parsed = registerSchema.parse({
      ...validRegistration,
      name: '  Asha Patel  ',
      email: '  Asha@Example.COM ',
    });

    expect(parsed.name).toBe('Asha Patel');
    expect(parsed.email).toBe('asha@example.com');
  });

  it('strips unknown fields so a client can never choose its own role', () => {
    const parsed = registerSchema.parse({ ...validRegistration, role: 'ADMIN' });

    expect(parsed).not.toHaveProperty('role');
  });

  it.each([
    ['an invalid email', { email: 'not-an-email' }, 'email'],
    ['a missing email', { email: undefined }, 'email'],
    ['an empty name', { name: '   ' }, 'name'],
    ['a password shorter than 8 characters', { password: 'abc123' }, 'password'],
    ['a password without a digit', { password: 'onlyletters' }, 'password'],
    ['a password without a letter', { password: '12345678' }, 'password'],
    [
      'a password longer than bcrypt’s 72-byte limit',
      { password: `a1${'x'.repeat(71)}` },
      'password',
    ],
  ])('rejects %s', (_case, override, field) => {
    const result = registerSchema.safeParse({ ...validRegistration, ...override });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });
});

describe('loginSchema', () => {
  it('accepts an email and password and normalises the email', () => {
    const parsed = loginSchema.parse({ email: ' Asha@Example.com ', password: 'anything' });

    expect(parsed).toEqual({ email: 'asha@example.com', password: 'anything' });
  });

  it.each([
    ['a missing password', { email: 'asha@example.com' }],
    ['an empty password', { email: 'asha@example.com', password: '' }],
    ['an invalid email', { email: 'nope', password: 'secret123' }],
  ])('rejects %s', (_case, body) => {
    expect(loginSchema.safeParse(body).success).toBe(false);
  });
});

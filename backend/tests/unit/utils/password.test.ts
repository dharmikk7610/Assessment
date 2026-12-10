import { hashPassword, verifyPassword } from '../../../src/utils/password';

// Low cost factor keeps the unit tests fast; production uses BCRYPT_SALT_ROUNDS from env.
const TEST_ROUNDS = 4;

describe('password utilities', () => {
  it('never returns the plain-text password as the hash', async () => {
    const hash = await hashPassword('Sup3r$ecretPass', TEST_ROUNDS);

    expect(hash).not.toBe('Sup3r$ecretPass');
    expect(hash).toMatch(/^\$2[aby]\$04\$/); // bcrypt format with the requested cost
  });

  it('produces a different hash each time thanks to a random salt', async () => {
    const first = await hashPassword('Sup3r$ecretPass', TEST_ROUNDS);
    const second = await hashPassword('Sup3r$ecretPass', TEST_ROUNDS);

    expect(first).not.toBe(second);
  });

  it('verifies the correct password against its hash', async () => {
    const hash = await hashPassword('Sup3r$ecretPass', TEST_ROUNDS);

    await expect(verifyPassword('Sup3r$ecretPass', hash)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('Sup3r$ecretPass', TEST_ROUNDS);

    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });
});

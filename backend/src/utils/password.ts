import bcrypt from 'bcrypt';

/**
 * bcrypt embeds a random salt and the cost factor inside the hash string,
 * so only the hash needs to be stored (like Spring Security's BCryptPasswordEncoder).
 */
export function hashPassword(plainText: string, saltRounds: number): Promise<string> {
  return bcrypt.hash(plainText, saltRounds);
}

/** Constant-time comparison of a plain-text password against a stored bcrypt hash. */
export function verifyPassword(plainText: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainText, hash);
}

/** Injectable abstraction so services don't depend on bcrypt directly. */
export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
  verify(plainText: string, hash: string): Promise<boolean>;
}

export function createPasswordHasher(saltRounds: number): PasswordHasher {
  return {
    hash: (plainText) => hashPassword(plainText, saltRounds),
    verify: verifyPassword,
  };
}

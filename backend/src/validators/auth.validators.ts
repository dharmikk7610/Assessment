import { z } from 'zod';

/** Trimmed, lower-cased email so "Asha@Example.com" and "asha@example.com" are one account. */
const emailField = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email('Email must be a valid email address').max(255));

/** bcrypt only uses the first 72 BYTES of a password and silently ignores the rest. */
const BCRYPT_MAX_BYTES = 72;

/**
 * z.object() strips unknown keys by default, so fields like `role` are dropped
 * before they ever reach the service layer.
 */
export const registerSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  email: emailField,
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_BYTES, {
      message: `Password must be at most ${BCRYPT_MAX_BYTES} bytes`,
    })
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a digit'),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

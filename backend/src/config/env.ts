import { z } from 'zod';

const JWT_EXPIRES_PATTERN = /^[1-9]\d*(ms|s|m|h|d|w|y)?$/i;

const trustProxyField = z
  .union([z.boolean(), z.number().int().nonnegative(), z.string()])
  .optional()
  .transform((value, ctx): boolean | number => {
    if (value === undefined || value === false || value === 'false' || value === '') {
      return false;
    }
    if (value === true || value === 'true') {
      return true;
    }
    if (typeof value === 'number') {
      return value;
    }
    if (/^\d+$/.test(value.trim())) {
      return Number(value.trim());
    }
    ctx.addIssue({
      code: 'custom',
      message: 'TRUST_PROXY must be true, false, or a non-negative integer hop count',
    });
    return z.NEVER;
  });

/**
 * Schema for every environment variable the API needs.
 * Comparable to a Spring `@ConfigurationProperties` class with `@Validated`:
 * the app refuses to start with missing or invalid configuration (fail fast).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(
      JWT_EXPIRES_PATTERN,
      'JWT_EXPIRES_IN must be a positive duration like "1h", "30m", "7d", or seconds',
    )
    .default('1h'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: trustProxyField,
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates a raw key/value source (defaults to process.env).
 * Taking the source as a parameter keeps this function pure and easy to unit test.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration -> ${problems}`);
  }

  return result.data;
}

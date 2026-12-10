import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client';
import { hashPassword } from '../utils/password';

const adminSeedSchema = z.object({
  ADMIN_NAME: z.string().trim().min(1, 'ADMIN_NAME is required').max(100),
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email('ADMIN_EMAIL must be a valid email')),
  ADMIN_PASSWORD: z
    .string()
    .min(12, 'ADMIN_PASSWORD must be at least 12 characters')
    .regex(/[a-z]/, 'ADMIN_PASSWORD needs a lowercase letter')
    .regex(/[A-Z]/, 'ADMIN_PASSWORD needs an uppercase letter')
    .regex(/\d/, 'ADMIN_PASSWORD needs a digit')
    .regex(/[^A-Za-z0-9]/, 'ADMIN_PASSWORD needs a symbol'),
});

export interface SeedAdminResult {
  status: 'created' | 'already-exists';
  email: string;
}

/**
 * Creates the initial administrator from configuration. Public registration always
 * creates USER accounts, so this is the only way an ADMIN can exist.
 *
 * Safe to run repeatedly. It never modifies an existing account: in particular it
 * refuses to promote a self-registered USER that happens to use the admin email,
 * because that would hand admin rights to whoever chose that account's password.
 */
export async function seedAdmin(
  prisma: PrismaClient,
  source: Record<string, string | undefined>,
  saltRounds: number,
): Promise<SeedAdminResult> {
  const parsed = adminSeedSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid admin seed configuration -> ${problems}`);
  }

  const { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'ADMIN') {
      throw new Error(
        `Email ${email} is already registered as a non-admin account; refusing to promote it. ` +
          'Choose a different ADMIN_EMAIL or resolve the account manually.',
      );
    }
    return { status: 'already-exists', email };
  }

  await prisma.user.create({
    data: { name, email, password: await hashPassword(password, saltRounds), role: 'ADMIN' },
  });
  return { status: 'created', email };
}

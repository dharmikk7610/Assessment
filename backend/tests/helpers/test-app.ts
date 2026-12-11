import pino from 'pino';
import { createApp } from '../../src/app';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { PrismaAdminRepository } from '../../src/repositories/admin.repository';
import { PrismaAuditLogRepository } from '../../src/repositories/audit-log.repository';
import { PrismaBookingRepository } from '../../src/repositories/booking.repository';
import { PrismaEventRepository } from '../../src/repositories/event.repository';
import { PrismaUserRepository } from '../../src/repositories/user.repository';
import { AdminService } from '../../src/services/admin.service';
import { AuditLogService } from '../../src/services/audit-log.service';
import { AuthService } from '../../src/services/auth.service';
import { BookingService } from '../../src/services/booking.service';
import { EventService } from '../../src/services/event.service';
import { JwtTokenService } from '../../src/services/token.service';
import { createPasswordHasher } from '../../src/utils/password';

export const TEST_JWT_SECRET = 'integration-test-secret-at-least-32-chars';

interface TestAppOptions {
  authRateLimit?: { windowMs: number; limit: number };
  bookingRateLimit?: { windowMs: number; limit: number };
  checkDatabase?: () => Promise<boolean>;
}

/**
 * Builds the real Express app wired to the test database — the Node equivalent of
 * @SpringBootTest + MockMvc. Uses a low bcrypt cost and a generous rate limit for speed.
 */
export function buildTestApp(prisma: PrismaClient, options: TestAppOptions = {}) {
  const auditRepo = new PrismaAuditLogRepository(prisma);
  const auditLogger = new AuditLogService(auditRepo);
  const tokens = new JwtTokenService(TEST_JWT_SECRET, '1h');
  const authService = new AuthService(
    new PrismaUserRepository(prisma),
    createPasswordHasher(4),
    tokens,
    auditLogger,
  );

  const eventService = new EventService(new PrismaEventRepository(prisma), undefined, auditLogger);
  const bookingService = new BookingService(
    new PrismaBookingRepository(prisma),
    undefined,
    auditLogger,
  );
  const adminService = new AdminService(new PrismaAdminRepository(prisma), auditRepo);

  const app = createApp({
    authService,
    eventService,
    bookingService,
    adminService,
    tokenService: tokens,
    corsOrigin: 'http://localhost:5173',
    logger: pino({ level: 'silent' }),
    authRateLimit: options.authRateLimit ?? { windowMs: 60_000, limit: 1_000 },
    bookingRateLimit: options.bookingRateLimit ?? { windowMs: 60_000, limit: 1_000 },
    checkDatabase:
      options.checkDatabase ??
      (async () => {
        await prisma.$queryRawUnsafe('SELECT 1');
        return true;
      }),
  });

  return { app, tokens };
}

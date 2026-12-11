import 'dotenv/config';
import { createApp } from './app';
import { createPrismaClient } from './config/database';
import { loadEnv } from './config/env';
import { PrismaBookingRepository } from './repositories/booking.repository';
import { PrismaEventRepository } from './repositories/event.repository';
import { PrismaUserRepository } from './repositories/user.repository';
import { AuthService } from './services/auth.service';
import { BookingService } from './services/booking.service';
import { EventService } from './services/event.service';
import { JwtTokenService } from './services/token.service';
import { createLogger } from './utils/logger';
import { createPasswordHasher } from './utils/password';

const AUTH_RATE_LIMIT = { windowMs: 15 * 60 * 1000, limit: 20 };

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const prisma = createPrismaClient(env.DATABASE_URL);

const tokenService = new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN);
const authService = new AuthService(
  new PrismaUserRepository(prisma),
  createPasswordHasher(env.BCRYPT_SALT_ROUNDS),
  tokenService,
);

const eventService = new EventService(new PrismaEventRepository(prisma));
const bookingService = new BookingService(new PrismaBookingRepository(prisma));

const app = createApp({
  authService,
  eventService,
  bookingService,
  tokenService,
  corsOrigin: env.CORS_ORIGIN,
  logger,
  authRateLimit: AUTH_RATE_LIMIT,
});

const server = app.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

/** Stop accepting requests, let in-flight ones finish, then release DB connections. */
function shutdown(signal: string): void {
  logger.info(`${signal} received, shutting down`);
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { AdminController } from './controllers/admin.controller';
import { AuthController } from './controllers/auth.controller';
import { BookingController } from './controllers/booking.controller';
import { EventController } from './controllers/event.controller';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import type { RateLimitOptions } from './middleware/rate-limit';
import { createAdminRouter } from './routes/admin.routes';
import { createAuthRouter } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';
import type { AdminService } from './services/admin.service';
import type { AuthService } from './services/auth.service';
import type { BookingService } from './services/booking.service';
import type { EventService } from './services/event.service';
import type { TokenService } from './services/token.service';

export interface AppDependencies {
  authService: AuthService;
  eventService: EventService;
  bookingService: BookingService;
  adminService: AdminService;
  tokenService: TokenService;
  corsOrigin: string;
  logger: Logger;
  authRateLimit: RateLimitOptions;
  bookingRateLimit?: RateLimitOptions;
  trustProxy?: boolean | number;
  checkDatabase?: () => Promise<boolean>;
}

/**
 * Builds the Express application from its dependencies (the "composition root").
 * It does not call listen(), so tests can drive it in-process with Supertest,
 * while server.ts wires production dependencies and starts the HTTP server.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  if (deps.trustProxy !== undefined && deps.trustProxy !== false) {
    app.set('trust proxy', deps.trustProxy);
  }

  app.use(helmet());
  // An allowlist (not a single string) makes cors omit the header for unknown origins
  const allowedOrigins = deps.corsOrigin
    .split(',')
    .map((origin) =>
      origin
        .trim()
        .replace(/^['"]|['"]$/g, '')
        .replace(/\/+$/, ''),
    )
    .filter(Boolean);
  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use(pinoHttp({ logger: deps.logger }));

  app.get('/health', async (_req, res) => {
    const dbUp = deps.checkDatabase ? await deps.checkDatabase().catch(() => false) : true;
    res.status(dbUp ? 200 : 503).json({
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'up' : 'down',
    });
  });

  app.use('/api/auth', createAuthRouter(new AuthController(deps.authService), deps.authRateLimit));
  app.use(
    '/api/events',
    createEventRouter(new EventController(deps.eventService), deps.tokenService),
  );

  app.use(
    '/api',
    createBookingRouter(
      new BookingController(deps.bookingService),
      deps.tokenService,
      deps.bookingRateLimit,
    ),
  );
  app.use(
    '/api/admin',
    createAdminRouter(new AdminController(deps.adminService), deps.tokenService),
  );

  app.use(notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}

import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { AuthController } from './controllers/auth.controller';
import { BookingController } from './controllers/booking.controller';
import { EventController } from './controllers/event.controller';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { createAuthRouter, type RateLimitOptions } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';
import type { AuthService } from './services/auth.service';
import type { BookingService } from './services/booking.service';
import type { EventService } from './services/event.service';
import type { TokenService } from './services/token.service';

export interface AppDependencies {
  authService: AuthService;
  eventService: EventService;
  bookingService: BookingService;
  tokenService: TokenService;
  corsOrigin: string;
  logger: Logger;
  authRateLimit: RateLimitOptions;
}

/**
 * Builds the Express application from its dependencies (the "composition root").
 * It does not call listen(), so tests can drive it in-process with Supertest,
 * while server.ts wires production dependencies and starts the HTTP server.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.use(helmet());
  // An allowlist (not a single string) makes cors omit the header for unknown origins
  const allowedOrigins = deps.corsOrigin.split(',').map((origin) => origin.trim());
  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use(pinoHttp({ logger: deps.logger }));

  app.use('/api/auth', createAuthRouter(new AuthController(deps.authService), deps.authRateLimit));
  app.use(
    '/api/events',
    createEventRouter(new EventController(deps.eventService), deps.tokenService),
  );

  app.use(
    '/api',
    createBookingRouter(new BookingController(deps.bookingService), deps.tokenService),
  );

  app.use(notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}

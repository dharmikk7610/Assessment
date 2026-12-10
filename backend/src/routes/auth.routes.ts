import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { AuthController } from '../controllers/auth.controller';
import { AppError } from '../errors/app-error';
import { validateBody } from '../middleware/validate-body';
import { loginSchema, registerSchema } from '../validators/auth.validators';

export interface RateLimitOptions {
  windowMs: number;
  limit: number;
}

export function createAuthRouter(controller: AuthController, rateLimitOptions: RateLimitOptions) {
  const router = Router();

  // Slows down brute-force password guessing and mass account creation
  const authLimiter = rateLimit({
    windowMs: rateLimitOptions.windowMs,
    limit: rateLimitOptions.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests, please try again later'));
    },
  });

  router.use(authLimiter);
  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);

  return router;
}

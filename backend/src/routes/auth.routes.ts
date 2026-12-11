import { Router } from 'express';
import type { AuthController } from '../controllers/auth.controller';
import { createRateLimiter, type RateLimitOptions } from '../middleware/rate-limit';
import { validateBody } from '../middleware/validate';
import { loginSchema, registerSchema } from '../validators/auth.validators';

export type { RateLimitOptions };

export function createAuthRouter(controller: AuthController, rateLimitOptions: RateLimitOptions) {
  const router = Router();

  // Slows down brute-force password guessing and mass account creation
  router.use(createRateLimiter(rateLimitOptions));
  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);

  return router;
}

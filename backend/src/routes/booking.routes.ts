import { Router } from 'express';
import type { BookingController } from '../controllers/booking.controller';
import { authenticate } from '../middleware/authenticate';
import { validateBody, validateParams } from '../middleware/validate';
import type { TokenService } from '../services/token.service';
import { bookTicketsSchema } from '../validators/booking.validators';
import { eventIdParamSchema } from '../validators/event.validators';

/** Mounted at /api. Any authenticated user (USER or ADMIN) may book tickets. */
export function createBookingRouter(controller: BookingController, tokens: TokenService): Router {
  const router = Router();

  router.post(
    '/events/:id/book',
    authenticate(tokens),
    validateParams(eventIdParamSchema),
    validateBody(bookTicketsSchema),
    controller.book,
  );

  return router;
}

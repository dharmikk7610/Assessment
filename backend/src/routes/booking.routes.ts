import { Router } from 'express';
import type { BookingController } from '../controllers/booking.controller';
import { authenticate } from '../middleware/authenticate';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import type { TokenService } from '../services/token.service';
import {
  bookingIdParamSchema,
  bookTicketsSchema,
  myBookingsQuerySchema,
} from '../validators/booking.validators';
import { eventIdParamSchema } from '../validators/event.validators';

/**
 * Mounted at /api. Every route requires a logged-in user (USER or ADMIN).
 * Ownership is enforced in the data layer: users only ever read or cancel their own bookings.
 */
export function createBookingRouter(controller: BookingController, tokens: TokenService): Router {
  const router = Router();
  const loggedIn = authenticate(tokens);

  router.post(
    '/events/:id/book',
    loggedIn,
    validateParams(eventIdParamSchema),
    validateBody(bookTicketsSchema),
    controller.book,
  );
  router.get('/bookings/me', loggedIn, validateQuery(myBookingsQuerySchema), controller.listMine);
  router.post(
    '/bookings/:id/cancel',
    loggedIn,
    validateParams(bookingIdParamSchema),
    controller.cancel,
  );

  return router;
}

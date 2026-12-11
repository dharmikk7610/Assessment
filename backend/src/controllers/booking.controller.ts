import type { Request, RequestHandler } from 'express';
import '../types/express';
import { UnauthorizedError } from '../errors/app-error';
import type { BookingService } from '../services/booking.service';
import type { AuthenticatedUser } from '../types/auth';
import type { BookTicketsInput, MyBookingsQuery } from '../validators/booking.validators';

/** authenticate always runs before these handlers; this guard is defensive and narrows the type. */
function currentUser(req: Request): AuthenticatedUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

export class BookingController {
  constructor(private readonly bookings: BookingService) {}

  book: RequestHandler = async (req, res) => {
    const { tickets } = req.body as BookTicketsInput;
    const booking = await this.bookings.book(
      currentUser(req).id,
      req.params['id'] as string,
      tickets,
    );
    res.status(201).json({ booking });
  };

  listMine: RequestHandler = async (req, res) => {
    const query = res.locals['query'] as MyBookingsQuery;
    res.json(await this.bookings.listForUser(currentUser(req).id, query));
  };

  cancel: RequestHandler = async (req, res) => {
    const booking = await this.bookings.cancel(currentUser(req).id, req.params['id'] as string);
    res.json({ booking });
  };
}

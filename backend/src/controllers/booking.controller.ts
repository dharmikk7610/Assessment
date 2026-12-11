import type { Request, RequestHandler } from 'express';
import '../types/express';
import { UnauthorizedError } from '../errors/app-error';
import { getValidatedQuery } from '../middleware/validate';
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
    const user = currentUser(req);
    const { tickets } = req.body as BookTicketsInput;
    const booking = await this.bookings.book(user.id, req.params['id'] as string, tickets, {
      actorId: user.id,
      ipAddress: req.ip ?? null,
    });
    res.status(201).json({ booking });
  };

  listMine: RequestHandler = async (req, res) => {
    const query = getValidatedQuery<MyBookingsQuery>(res);
    res.json(await this.bookings.listForUser(currentUser(req).id, query));
  };

  cancel: RequestHandler = async (req, res) => {
    const user = currentUser(req);
    const booking = await this.bookings.cancel(user.id, req.params['id'] as string, {
      actorId: user.id,
      ipAddress: req.ip ?? null,
    });
    res.json({ booking });
  };
}

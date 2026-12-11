import type { RequestHandler } from 'express';
import '../types/express';
import { UnauthorizedError } from '../errors/app-error';
import type { BookingService } from '../services/booking.service';
import type { BookTicketsInput } from '../validators/booking.validators';

export class BookingController {
  constructor(private readonly bookings: BookingService) {}

  book: RequestHandler = async (req, res) => {
    if (!req.user) throw new UnauthorizedError(); // authenticate always runs first; defensive
    const { tickets } = req.body as BookTicketsInput;

    const booking = await this.bookings.book(req.user.id, req.params['id'] as string, tickets);
    res.status(201).json({ booking });
  };
}

import type { Request, Response } from 'express';
import { getValidatedQuery } from '../middleware/validate';
import type { AdminService } from '../services/admin.service';
import type {
  AdminActivityLogsQuery,
  AdminBookingsQuery,
  AdminEventsQuery,
  AdminPaginationQuery,
  AdminUsersQuery,
} from '../validators/admin.validators';

export class AdminController {
  constructor(private readonly admin: AdminService) {}

  getDashboardStats = async (_req: Request, res: Response): Promise<void> => {
    const stats = await this.admin.getDashboardStats();
    res.status(200).json(stats);
  };

  listEvents = async (_req: Request, res: Response): Promise<void> => {
    const query = getValidatedQuery<AdminEventsQuery>(res);
    const result = await this.admin.listEvents(query);
    res.status(200).json(result);
  };

  listUsers = async (_req: Request, res: Response): Promise<void> => {
    const query = getValidatedQuery<AdminUsersQuery>(res);
    const result = await this.admin.listUsers(query);
    res.status(200).json(result);
  };

  getUserById = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const user = await this.admin.getUserById(id);
    res.status(200).json({ user });
  };

  getUserBookings = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const query = getValidatedQuery<AdminPaginationQuery>(res);
    const result = await this.admin.getUserBookings(id, query);
    res.status(200).json(result);
  };

  listBookings = async (_req: Request, res: Response): Promise<void> => {
    const query = getValidatedQuery<AdminBookingsQuery>(res);
    const result = await this.admin.listBookings(query);
    res.status(200).json(result);
  };

  getBookingById = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const booking = await this.admin.getBookingById(id);
    res.status(200).json({ booking });
  };

  listActivityLogs = async (_req: Request, res: Response): Promise<void> => {
    const query = getValidatedQuery<AdminActivityLogsQuery>(res);
    const result = await this.admin.listActivityLogs(query);
    res.status(200).json(result);
  };
}

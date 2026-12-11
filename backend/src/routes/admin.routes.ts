import { Router } from 'express';
import type { AdminController } from '../controllers/admin.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validateParams, validateQuery } from '../middleware/validate';
import type { TokenService } from '../services/token.service';
import {
  adminActivityLogsQuerySchema,
  adminBookingsQuerySchema,
  adminEventsQuerySchema,
  adminIdParamSchema,
  adminPaginationQuerySchema,
  adminUsersQuerySchema,
} from '../validators/admin.validators';

export function createAdminRouter(controller: AdminController, tokens: TokenService): Router {
  const router = Router();
  const requireAdmin = [authenticate(tokens), authorize('ADMIN')] as const;

  router.get('/dashboard/stats', ...requireAdmin, controller.getDashboardStats);
  router.get(
    '/events',
    ...requireAdmin,
    validateQuery(adminEventsQuerySchema),
    controller.listEvents,
  );
  router.get('/users', ...requireAdmin, validateQuery(adminUsersQuerySchema), controller.listUsers);
  router.get(
    '/users/:id',
    ...requireAdmin,
    validateParams(adminIdParamSchema),
    controller.getUserById,
  );
  router.get(
    '/users/:id/bookings',
    ...requireAdmin,
    validateParams(adminIdParamSchema),
    validateQuery(adminPaginationQuerySchema),
    controller.getUserBookings,
  );
  router.get(
    '/bookings',
    ...requireAdmin,
    validateQuery(adminBookingsQuerySchema),
    controller.listBookings,
  );
  router.get(
    '/bookings/:id',
    ...requireAdmin,
    validateParams(adminIdParamSchema),
    controller.getBookingById,
  );
  router.get(
    '/activity-logs',
    ...requireAdmin,
    validateQuery(adminActivityLogsQuerySchema),
    controller.listActivityLogs,
  );

  return router;
}

import { NotFoundError } from '../errors/app-error';
import type {
  AdminBookingDetail,
  AdminBookingItem,
  AdminDashboardStats,
  AdminEventListItem,
  AdminRepository,
  AdminUserBookingItem,
  AdminUserDetail,
  AdminUserSummary,
} from '../repositories/admin.repository';
import type { AuditLogRecord, AuditLogRepository } from '../repositories/audit-log.repository';
import { paginate, type Paginated } from '../types/pagination';
import type {
  AdminActivityLogsQuery,
  AdminBookingsQuery,
  AdminEventsQuery,
  AdminPaginationQuery,
  AdminUsersQuery,
} from '../validators/admin.validators';

export class AdminService {
  constructor(
    private readonly adminRepo: AdminRepository,
    private readonly auditRepo: AuditLogRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getDashboardStats(): Promise<AdminDashboardStats> {
    return this.adminRepo.getDashboardStats(this.now());
  }

  async listEvents(query: AdminEventsQuery): Promise<Paginated<AdminEventListItem>> {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await this.adminRepo.listEvents({
      q: query.q,
      category: query.category,
      status: query.status,
      now: this.now(),
      skip,
      take: query.limit,
    });
    return paginate(items, query.page, query.limit, total);
  }

  async listUsers(query: AdminUsersQuery): Promise<Paginated<AdminUserSummary>> {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await this.adminRepo.listUsers({
      q: query.q,
      role: query.role,
      skip,
      take: query.limit,
    });
    return paginate(items, query.page, query.limit, total);
  }

  async getUserById(id: string): Promise<AdminUserDetail> {
    const user = await this.adminRepo.findUserById(id);
    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }
    return user;
  }

  async getUserBookings(
    userId: string,
    query: AdminPaginationQuery,
  ): Promise<Paginated<AdminUserBookingItem>> {
    const exists = await this.adminRepo.userExists(userId);
    if (!exists) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await this.adminRepo.findUserBookings(userId, skip, query.limit);
    return paginate(items, query.page, query.limit, total);
  }

  async listBookings(query: AdminBookingsQuery): Promise<Paginated<AdminBookingItem>> {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await this.adminRepo.listBookings({
      q: query.q,
      status: query.status,
      eventId: query.eventId,
      from: query.from,
      to: query.to,
      skip,
      take: query.limit,
    });
    return paginate(items, query.page, query.limit, total);
  }

  async getBookingById(id: string): Promise<AdminBookingDetail> {
    const booking = await this.adminRepo.findBookingById(id);
    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }
    return booking;
  }

  async listActivityLogs(query: AdminActivityLogsQuery): Promise<Paginated<AuditLogRecord>> {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await this.auditRepo.search({
      action: query.action,
      entityType: query.entityType,
      actorId: query.actorId,
      from: query.from,
      to: query.to,
      skip,
      take: query.limit,
    });
    return paginate(items, query.page, query.limit, total);
  }
}

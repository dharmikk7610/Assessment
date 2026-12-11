export type UserRole = 'USER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterResponse {
  user: User;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  eventDateTime: string;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventSearchParams {
  page?: number;
  limit?: number;
  includePast?: boolean;
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  eventDateTime: string;
  ticketPrice: number;
  totalSeats: number;
}

export type UpdateEventPayload = Partial<Omit<CreateEventPayload, 'totalSeats'>>;

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  eventDateTime: string;
}

export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  bookingDateTime: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  event: BookingEventSummary;
}

export interface ApiFieldIssue {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: ApiFieldIssue[];
  };
}

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'USER_REGISTERED'
  | 'EVENT_CREATED'
  | 'EVENT_UPDATED'
  | 'EVENT_DELETED'
  | 'SEATS_ADDED'
  | 'BOOKING_CREATED'
  | 'BOOKING_CANCELLED';

export type AuditEntityType = 'AUTH' | 'USER' | 'EVENT' | 'BOOKING';

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
}

export interface AdminDashboardSummary {
  totalUsers: number;
  totalEvents: number;
  upcomingEvents: number;
  pastEvents: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalTicketsSold: number;
  availableSeats: number;
  bookingRevenue: string;
}

export interface EventPopularityItem {
  eventId: string;
  eventCode: string;
  name: string;
  venue: string;
  totalSeats: number;
  availableSeats: number;
  ticketsSold: number;
  revenue: string;
}

export interface BookingsOverTimePoint {
  date: string;
  confirmedBookings: number;
  cancelledBookings: number;
  tickets: number;
  revenue: string;
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
  bookingsCount: number;
}

export interface AdminUserDetail extends AdminUserSummary {
  confirmedBookingsCount: number;
  totalSpent: string;
}

export interface AdminBookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  bookingDateTime: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; email: string };
  event: BookingEventSummary;
}

export interface AdminBookingDetail extends Omit<AdminBookingItem, 'user' | 'event'> {
  user: { id: string; name: string; email: string; role: UserRole };
  event: BookingEventSummary & { ticketPrice: string };
}

export interface AdminEventListItem extends EventItem {
  confirmedBookingsCount: number;
  ticketsSold: number;
  bookingRevenue: string;
}

export interface AdminDashboardStats {
  summary: AdminDashboardSummary;
  charts: {
    bookingStatusDistribution: { confirmed: number; cancelled: number };
    eventPopularity: EventPopularityItem[];
    bookingsOverTime: BookingsOverTimePoint[];
  };
  recent: {
    users: Array<{ id: string; name: string; email: string; role: UserRole; createdAt: string }>;
    bookings: AdminBookingItem[];
    activity: AuditLogItem[];
  };
}

export type AdminEventStatusFilter = 'all' | 'upcoming' | 'past' | 'sold_out';

export interface AdminEventsParams {
  page?: number;
  limit?: number;
  q?: string;
  category?: string;
  status?: AdminEventStatusFilter;
}

export interface AdminUsersParams {
  page?: number;
  limit?: number;
  q?: string;
  role?: UserRole;
}

export interface AdminBookingsParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: BookingStatus;
  eventId?: string;
  from?: string;
  to?: string;
}

export interface AdminActivityLogsParams {
  page?: number;
  limit?: number;
  action?: AuditAction;
  entityType?: AuditEntityType;
  actorId?: string;
  from?: string;
  to?: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  checkedAt?: string;
}

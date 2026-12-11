import type { AxiosInstance } from 'axios';
import { getApiBaseUrl } from '../config/env';
import type {
  AdminActivityLogsParams,
  AdminBookingDetail,
  AdminBookingItem,
  AdminBookingsParams,
  AdminDashboardStats,
  AdminEventListItem,
  AdminEventsParams,
  AdminUserDetail,
  AdminUsersParams,
  AdminUserSummary,
  AuditLogItem,
  AuthResponse,
  BookingItem,
  CreateEventPayload,
  EventItem,
  EventSearchParams,
  HealthStatus,
  PaginatedResponse,
  RegisterResponse,
  UpdateEventPayload,
} from '../types/api';
import { createApiClient } from './apiClient';

export interface AuthApi {
  register(payload: { name: string; email: string; password: string }): Promise<RegisterResponse>;
  login(payload: { email: string; password: string }): Promise<AuthResponse>;
}

export interface EventsApi {
  list(params?: EventSearchParams): Promise<PaginatedResponse<EventItem>>;
  search(params: EventSearchParams): Promise<PaginatedResponse<EventItem>>;
  getById(id: string): Promise<{ event: EventItem }>;
  create(payload: CreateEventPayload): Promise<{ event: EventItem }>;
  update(id: string, payload: UpdateEventPayload): Promise<{ event: EventItem }>;
  remove(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<{ event: EventItem }>;
}

export interface BookingsApi {
  book(eventId: string, tickets: number): Promise<{ booking: BookingItem }>;
  listMine(params?: { page?: number; limit?: number }): Promise<PaginatedResponse<BookingItem>>;
  cancel(bookingId: string): Promise<{ booking: BookingItem }>;
}

export interface AdminApi {
  getDashboardStats(): Promise<AdminDashboardStats>;
  listEvents(params?: AdminEventsParams): Promise<PaginatedResponse<AdminEventListItem>>;
  listUsers(params?: AdminUsersParams): Promise<PaginatedResponse<AdminUserSummary>>;
  getUserById(id: string): Promise<{ user: AdminUserDetail }>;
  getUserBookings(
    id: string,
    params?: { page?: number; limit?: number },
  ): Promise<PaginatedResponse<BookingItem>>;
  listBookings(params?: AdminBookingsParams): Promise<PaginatedResponse<AdminBookingItem>>;
  getBookingById(id: string): Promise<{ booking: AdminBookingDetail }>;
  listActivityLogs(params?: AdminActivityLogsParams): Promise<PaginatedResponse<AuditLogItem>>;
}

export interface AppApi {
  auth: AuthApi;
  events: EventsApi;
  bookings: BookingsApi;
  admin?: AdminApi;
  health?: () => Promise<HealthStatus>;
}

export function requireAdminApi(api: AppApi): AdminApi {
  if (!api.admin) {
    throw new Error('Admin API client is not configured');
  }
  return api.admin;
}

function cleanParams(params: object): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      result[key] = value as string | number | boolean;
    }
  }
  return result;
}

export function createAppApi(client: AxiosInstance): AppApi {
  return {
    auth: {
      async register(payload) {
        const { data } = await client.post<RegisterResponse>('/api/auth/register', payload);
        return data;
      },
      async login(payload) {
        const { data } = await client.post<AuthResponse>('/api/auth/login', payload);
        return data;
      },
    },
    events: {
      async list(params = {}) {
        const { data } = await client.get<PaginatedResponse<EventItem>>('/api/events', {
          params: cleanParams(params),
        });
        return data;
      },
      async search(params) {
        const { data } = await client.get<PaginatedResponse<EventItem>>('/api/events/search', {
          params: cleanParams(params),
        });
        return data;
      },
      async getById(id) {
        const { data } = await client.get<{ event: EventItem }>(`/api/events/${id}`);
        return data;
      },
      async create(payload) {
        const { data } = await client.post<{ event: EventItem }>('/api/events', payload);
        return data;
      },
      async update(id, payload) {
        const { data } = await client.put<{ event: EventItem }>(`/api/events/${id}`, payload);
        return data;
      },
      async remove(id) {
        await client.delete(`/api/events/${id}`);
      },
      async addSeats(id, seats) {
        const { data } = await client.post<{ event: EventItem }>(`/api/events/${id}/add-seats`, {
          seats,
        });
        return data;
      },
    },
    bookings: {
      async book(eventId, tickets) {
        const { data } = await client.post<{ booking: BookingItem }>(
          `/api/events/${eventId}/book`,
          { tickets },
        );
        return data;
      },
      async listMine(params = {}) {
        const { data } = await client.get<PaginatedResponse<BookingItem>>('/api/bookings/me', {
          params: cleanParams(params),
        });
        return data;
      },
      async cancel(bookingId) {
        const { data } = await client.post<{ booking: BookingItem }>(
          `/api/bookings/${bookingId}/cancel`,
        );
        return data;
      },
    },
    admin: {
      async getDashboardStats() {
        const { data } = await client.get<AdminDashboardStats>('/api/admin/dashboard/stats');
        return data;
      },
      async listEvents(params = {}) {
        const { data } = await client.get<PaginatedResponse<AdminEventListItem>>(
          '/api/admin/events',
          { params: cleanParams(params) },
        );
        return data;
      },
      async listUsers(params = {}) {
        const { data } = await client.get<PaginatedResponse<AdminUserSummary>>('/api/admin/users', {
          params: cleanParams(params),
        });
        return data;
      },
      async getUserById(id) {
        const { data } = await client.get<{ user: AdminUserDetail }>(`/api/admin/users/${id}`);
        return data;
      },
      async getUserBookings(id, params = {}) {
        const { data } = await client.get<PaginatedResponse<BookingItem>>(
          `/api/admin/users/${id}/bookings`,
          { params: cleanParams(params) },
        );
        return data;
      },
      async listBookings(params = {}) {
        const { data } = await client.get<PaginatedResponse<AdminBookingItem>>(
          '/api/admin/bookings',
          { params: cleanParams(params) },
        );
        return data;
      },
      async getBookingById(id) {
        const { data } = await client.get<{ booking: AdminBookingDetail }>(
          `/api/admin/bookings/${id}`,
        );
        return data;
      },
      async listActivityLogs(params = {}) {
        const { data } = await client.get<PaginatedResponse<AuditLogItem>>(
          '/api/admin/activity-logs',
          { params: cleanParams(params) },
        );
        return data;
      },
    },
    async health() {
      const { data } = await client.get<HealthStatus>('/health');
      return {
        status: data.status,
        database: data.database,
        checkedAt: data.checkedAt ?? new Date().toISOString(),
      };
    },
  };
}

let tokenGetter: () => string | null = () => null;
let unauthorizedHandler: () => void = () => {};

export function bindApiAuth(getToken: () => string | null, onUnauthorized: () => void): void {
  tokenGetter = getToken;
  unauthorizedHandler = onUnauthorized;
}

const sharedClient = createApiClient({
  baseURL: getApiBaseUrl(),
  getToken: () => tokenGetter(),
  onUnauthorized: () => unauthorizedHandler(),
});

export const appApi: AppApi = createAppApi(sharedClient);

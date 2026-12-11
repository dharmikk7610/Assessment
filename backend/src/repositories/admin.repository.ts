import { Prisma, type PrismaClient } from '../generated/prisma/client';
import type { AuditLogRecord } from './audit-log.repository';
import type { BookingEventSummary, BookingStatus } from './booking.repository';
import type { EventRecord } from './event.repository';
import { containsInsensitive } from '../utils/sql';

export type UserRole = 'USER' | 'ADMIN';
export type AdminEventStatusFilter = 'all' | 'upcoming' | 'past' | 'sold_out';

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
  createdAt: Date;
  updatedAt: Date;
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
  bookingDateTime: Date;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; email: string };
  event: BookingEventSummary;
}

export interface AdminBookingDetail extends Omit<AdminBookingItem, 'user' | 'event'> {
  user: { id: string; name: string; email: string; role: UserRole };
  event: BookingEventSummary & { ticketPrice: string };
}

export interface AdminUserBookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  bookingDateTime: Date;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
  event: BookingEventSummary;
}

export interface AdminEventListItem extends EventRecord {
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
    users: Array<{ id: string; name: string; email: string; role: UserRole; createdAt: Date }>;
    bookings: AdminBookingItem[];
    activity: AuditLogRecord[];
  };
}

export interface AdminEventsSearchCriteria {
  q?: string | undefined;
  category?: string | undefined;
  status: AdminEventStatusFilter;
  now: Date;
  skip: number;
  take: number;
}

export interface AdminUsersSearchCriteria {
  q?: string | undefined;
  role?: UserRole | undefined;
  skip: number;
  take: number;
}

export interface AdminBookingsSearchCriteria {
  q?: string | undefined;
  status?: BookingStatus | undefined;
  eventId?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  skip: number;
  take: number;
}

export interface AdminRepository {
  getDashboardStats(now: Date): Promise<AdminDashboardStats>;
  listEvents(
    criteria: AdminEventsSearchCriteria,
  ): Promise<{ items: AdminEventListItem[]; total: number }>;
  listUsers(
    criteria: AdminUsersSearchCriteria,
  ): Promise<{ items: AdminUserSummary[]; total: number }>;
  findUserById(id: string): Promise<AdminUserDetail | null>;
  userExists(id: string): Promise<boolean>;
  findUserBookings(
    userId: string,
    skip: number,
    take: number,
  ): Promise<{ items: AdminUserBookingItem[]; total: number }>;
  listBookings(
    criteria: AdminBookingsSearchCriteria,
  ): Promise<{ items: AdminBookingItem[]; total: number }>;
  findBookingById(id: string): Promise<AdminBookingDetail | null>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const safeUserSummarySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

const bookingEventSummarySelect = {
  id: true,
  eventCode: true,
  name: true,
  venue: true,
  eventDateTime: true,
} as const;

function toMoneyString(value: Prisma.Decimal | null | undefined): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

export class PrismaAdminRepository implements AdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getDashboardStats(now: Date): Promise<AdminDashboardStats> {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalEvents,
      upcomingEvents,
      pastEvents,
      upcomingSeatsAgg,
      bookingStatusGroups,
      popularEventGroups,
      bookingsForTimeline,
      recentUsers,
      recentBookingRows,
      recentAuditRows,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.event.count(),
      this.prisma.event.count({ where: { eventDateTime: { gt: now } } }),
      this.prisma.event.count({ where: { eventDateTime: { lte: now } } }),
      this.prisma.event.aggregate({
        where: { eventDateTime: { gt: now } },
        _sum: { availableSeats: true },
      }),
      this.prisma.booking.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { tickets: true, totalPrice: true },
      }),
      this.prisma.booking.groupBy({
        by: ['eventId'],
        where: { status: 'CONFIRMED' },
        _sum: { tickets: true, totalPrice: true },
        orderBy: { _sum: { tickets: 'desc' } },
        take: 8,
      }),
      this.prisma.booking.findMany({
        where: { bookingDateTime: { gte: thirtyDaysAgo } },
        select: {
          bookingDateTime: true,
          status: true,
          tickets: true,
          totalPrice: true,
        },
        orderBy: { bookingDateTime: 'asc' },
      }),
      this.prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
      this.prisma.booking.findMany({
        include: {
          user: { select: { id: true, name: true, email: true } },
          event: { select: bookingEventSummarySelect },
        },
        orderBy: [{ bookingDateTime: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
      this.prisma.auditLog.findMany({
        include: { actor: { select: { id: true, name: true, email: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 8,
      }),
    ]);

    const confirmedGroup = bookingStatusGroups.find((g) => g.status === 'CONFIRMED');
    const cancelledGroup = bookingStatusGroups.find((g) => g.status === 'CANCELLED');

    const confirmedBookings = confirmedGroup?._count._all ?? 0;
    const cancelledBookings = cancelledGroup?._count._all ?? 0;
    const totalBookings = confirmedBookings + cancelledBookings;
    const totalTicketsSold = confirmedGroup?._sum.tickets ?? 0;
    const bookingRevenue = toMoneyString(confirmedGroup?._sum.totalPrice);
    const availableSeats = upcomingSeatsAgg._sum.availableSeats ?? 0;

    const popularEventIds = popularEventGroups.map((g) => g.eventId);
    const popularEvents =
      popularEventIds.length > 0
        ? await this.prisma.event.findMany({
            where: { id: { in: popularEventIds } },
            select: {
              id: true,
              eventCode: true,
              name: true,
              venue: true,
              totalSeats: true,
              availableSeats: true,
            },
          })
        : [];
    const popularEventMap = new Map(popularEvents.map((e) => [e.id, e]));

    const eventPopularity: EventPopularityItem[] = [];
    for (const group of popularEventGroups) {
      const ev = popularEventMap.get(group.eventId);
      if (!ev) continue;
      eventPopularity.push({
        eventId: ev.id,
        eventCode: ev.eventCode,
        name: ev.name,
        venue: ev.venue,
        totalSeats: ev.totalSeats,
        availableSeats: ev.availableSeats,
        ticketsSold: group._sum.tickets ?? 0,
        revenue: toMoneyString(group._sum.totalPrice),
      });
    }

    const timelineMap = new Map<
      string,
      {
        confirmedBookings: number;
        cancelledBookings: number;
        tickets: number;
        revenue: Prisma.Decimal;
      }
    >();
    for (const row of bookingsForTimeline) {
      const dateKey = row.bookingDateTime.toISOString().slice(0, 10);
      const current = timelineMap.get(dateKey) ?? {
        confirmedBookings: 0,
        cancelledBookings: 0,
        tickets: 0,
        revenue: new Prisma.Decimal(0),
      };
      if (row.status === 'CONFIRMED') {
        current.confirmedBookings += 1;
        current.tickets += row.tickets;
        current.revenue = current.revenue.add(row.totalPrice);
      } else {
        current.cancelledBookings += 1;
      }
      timelineMap.set(dateKey, current);
    }

    const bookingsOverTime: BookingsOverTimePoint[] = [...timelineMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, bucket]) => ({
        date,
        confirmedBookings: bucket.confirmedBookings,
        cancelledBookings: bucket.cancelledBookings,
        tickets: bucket.tickets,
        revenue: bucket.revenue.toFixed(2),
      }));

    return {
      summary: {
        totalUsers,
        totalEvents,
        upcomingEvents,
        pastEvents,
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        totalTicketsSold,
        availableSeats,
        bookingRevenue,
      },
      charts: {
        bookingStatusDistribution: {
          confirmed: confirmedBookings,
          cancelled: cancelledBookings,
        },
        eventPopularity,
        bookingsOverTime,
      },
      recent: {
        users: recentUsers,
        bookings: recentBookingRows.map((row) => ({
          ...row,
          unitPrice: row.unitPrice.toFixed(2),
          totalPrice: row.totalPrice.toFixed(2),
        })),
        activity: recentAuditRows.map((row) => ({
          ...row,
          metadata:
            row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
              ? (row.metadata as Record<string, unknown>)
              : null,
        })),
      },
    };
  }

  async listEvents(
    criteria: AdminEventsSearchCriteria,
  ): Promise<{ items: AdminEventListItem[]; total: number }> {
    const statusWhere: Prisma.EventWhereInput =
      criteria.status === 'upcoming'
        ? { eventDateTime: { gt: criteria.now } }
        : criteria.status === 'past'
          ? { eventDateTime: { lte: criteria.now } }
          : criteria.status === 'sold_out'
            ? { availableSeats: 0 }
            : {};

    const where: Prisma.EventWhereInput = {
      ...statusWhere,
      ...(criteria.category
        ? { category: { equals: criteria.category, mode: 'insensitive' } }
        : {}),
      ...(criteria.q
        ? {
            OR: [
              { name: containsInsensitive(criteria.q) },
              { eventCode: containsInsensitive(criteria.q) },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({
        where,
        orderBy: [{ eventDateTime: 'asc' }, { id: 'asc' }],
        skip: criteria.skip,
        take: criteria.take,
      }),
      this.prisma.event.count({ where }),
    ]);

    const eventIds = rows.map((row) => row.id);
    const bookingAggs =
      eventIds.length > 0
        ? await this.prisma.booking.groupBy({
            by: ['eventId'],
            where: { eventId: { in: eventIds }, status: 'CONFIRMED' },
            _count: { _all: true },
            _sum: { tickets: true, totalPrice: true },
          })
        : [];
    const statsByEventId = new Map(bookingAggs.map((agg) => [agg.eventId, agg]));

    const items: AdminEventListItem[] = rows.map((row) => {
      const stats = statsByEventId.get(row.id);
      return {
        ...row,
        ticketPrice: row.ticketPrice.toFixed(2),
        confirmedBookingsCount: stats?._count._all ?? 0,
        ticketsSold: stats?._sum.tickets ?? 0,
        bookingRevenue: toMoneyString(stats?._sum.totalPrice),
      };
    });

    return { items, total };
  }

  async listUsers(
    criteria: AdminUsersSearchCriteria,
  ): Promise<{ items: AdminUserSummary[]; total: number }> {
    const where: Prisma.UserWhereInput = {
      ...(criteria.role ? { role: criteria.role } : {}),
      ...(criteria.q
        ? {
            OR: [
              { name: containsInsensitive(criteria.q) },
              { email: containsInsensitive(criteria.q) },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          ...safeUserSummarySelect,
          _count: { select: { bookings: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: criteria.skip,
        take: criteria.take,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        bookingsCount: row._count.bookings,
      })),
      total,
    };
  }

  async findUserById(id: string): Promise<AdminUserDetail | null> {
    const [user, confirmedAgg] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id },
        select: {
          ...safeUserSummarySelect,
          _count: { select: { bookings: true } },
        },
      }),
      this.prisma.booking.aggregate({
        where: { userId: id, status: 'CONFIRMED' },
        _count: { _all: true },
        _sum: { totalPrice: true },
      }),
    ]);

    if (!user) return null;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      bookingsCount: user._count.bookings,
      confirmedBookingsCount: confirmedAgg._count._all,
      totalSpent: toMoneyString(confirmedAgg._sum.totalPrice),
    };
  }

  async userExists(id: string): Promise<boolean> {
    const count = await this.prisma.user.count({ where: { id } });
    return count > 0;
  }

  async findUserBookings(
    userId: string,
    skip: number,
    take: number,
  ): Promise<{ items: AdminUserBookingItem[]; total: number }> {
    const where: Prisma.BookingWhereInput = { userId };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: { event: { select: bookingEventSummarySelect } },
        orderBy: [{ bookingDateTime: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        unitPrice: row.unitPrice.toFixed(2),
        totalPrice: row.totalPrice.toFixed(2),
      })),
      total,
    };
  }

  async listBookings(
    criteria: AdminBookingsSearchCriteria,
  ): Promise<{ items: AdminBookingItem[]; total: number }> {
    const q = criteria.q;
    const where: Prisma.BookingWhereInput = {
      ...(criteria.status ? { status: criteria.status } : {}),
      ...(criteria.eventId ? { eventId: criteria.eventId } : {}),
      ...(criteria.from || criteria.to
        ? { bookingDateTime: { gte: criteria.from, lte: criteria.to } }
        : {}),
      ...(q
        ? {
            OR: [
              ...(UUID_PATTERN.test(q) ? [{ id: q }] : []),
              { user: { name: containsInsensitive(q) } },
              { user: { email: containsInsensitive(q) } },
              { event: { name: containsInsensitive(q) } },
              { event: { eventCode: containsInsensitive(q) } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          event: { select: bookingEventSummarySelect },
        },
        orderBy: [{ bookingDateTime: 'desc' }, { id: 'desc' }],
        skip: criteria.skip,
        take: criteria.take,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        unitPrice: row.unitPrice.toFixed(2),
        totalPrice: row.totalPrice.toFixed(2),
      })),
      total,
    };
  }

  async findBookingById(id: string): Promise<AdminBookingDetail | null> {
    const row = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        event: { select: { ...bookingEventSummarySelect, ticketPrice: true } },
      },
    });

    if (!row) return null;

    return {
      ...row,
      unitPrice: row.unitPrice.toFixed(2),
      totalPrice: row.totalPrice.toFixed(2),
      event: {
        ...row.event,
        ticketPrice: row.event.ticketPrice.toFixed(2),
      },
    };
  }
}

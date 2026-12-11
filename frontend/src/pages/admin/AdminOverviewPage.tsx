import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Armchair,
  CalendarDays,
  DollarSign,
  RefreshCw,
  Ticket,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Skeleton, TableSkeleton } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../contexts/AuthContext';
import { requireAdminApi } from '../../services/api';
import { extractApiError } from '../../services/apiClient';
import type { AdminDashboardStats } from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';

export function AdminOverviewPage() {
  const { api } = useAuth();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .getDashboardStats()
      .then((data) => {
        if (!active) return;
        setStats(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, reloadNonce]);

  if (loading && !stats) {
    return (
      <div data-testid="overview-loading" className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="mt-3 h-7 w-24" />
              <Skeleton className="mt-2 h-3 w-36" />
            </div>
          ))}
        </div>
        <TableSkeleton rows={4} columns={4} />
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#FF6B6B]/30 bg-rose-50 p-6 text-rose-900"
      >
        <p className="text-sm font-semibold">Unable to load dashboard analytics</p>
        <p className="mt-1 text-sm text-rose-800">{error}</p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#101828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2939]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const { summary, charts, recent } = stats;
  const totalStatusCount =
    charts.bookingStatusDistribution.confirmed + charts.bookingStatusDistribution.cancelled;
  const confirmedPct =
    totalStatusCount > 0
      ? Math.round((charts.bookingStatusDistribution.confirmed / totalStatusCount) * 100)
      : 0;
  const cancelledPct = totalStatusCount > 0 ? 100 - confirmedPct : 0;

  const maxDailyVolume = Math.max(
    1,
    ...charts.bookingsOverTime.map((pt) => pt.confirmedBookings + pt.cancelledBookings),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Platform Overview</h1>
          <p className="mt-0.5 text-sm text-[#667085]">
            Live ticket inventory, snapshot revenue, and recent activity across StagePass.
          </p>
        </div>
        <button
          type="button"
          onClick={retry}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#1D2939] shadow-xs hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh data
        </button>
      </div>

      {/* KPI summary grid */}
      <section aria-label="Platform metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Booking Revenue"
          value={formatMoney(summary.bookingRevenue)}
          hint="Confirmed booking price snapshots"
          icon={DollarSign}
          tone="emerald"
        />
        <StatCard
          label="Registered Users"
          value={summary.totalUsers}
          hint="Active user & admin accounts"
          icon={Users}
          tone="violet"
        />
        <StatCard
          label="Total Events"
          value={summary.totalEvents}
          hint={`${summary.upcomingEvents} upcoming · ${summary.pastEvents} past`}
          icon={CalendarDays}
          tone="navy"
        />
        <StatCard
          label="Bookings"
          value={summary.totalBookings}
          hint={`${summary.confirmedBookings} confirmed · ${summary.cancelledBookings} cancelled`}
          icon={Activity}
          tone="violet"
        />
        <StatCard
          label="Tickets Sold"
          value={summary.totalTicketsSold}
          hint="Confirmed reservation seats"
          icon={Ticket}
          tone="emerald"
        />
        <StatCard
          label="Available Seats"
          value={summary.availableSeats}
          hint="Open inventory across upcoming events"
          icon={Armchair}
          tone="coral"
        />
      </section>

      {/* Visualizations */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#101828]">Bookings Over Time</h2>
              <p className="text-xs text-[#667085]">Daily volume over the last 30 days</p>
            </div>
            <Badge tone="violet">{charts.bookingsOverTime.length} active days</Badge>
          </div>

          {charts.bookingsOverTime.length === 0 ? (
            <p className="mt-8 rounded-lg bg-[#F7F8FC] py-10 text-center text-sm text-[#667085]">
              No booking history recorded in the last 30 days.
            </p>
          ) : (
            <div className="mt-5 flex h-44 items-end gap-2 overflow-x-auto border-b border-slate-100 pb-2">
              {charts.bookingsOverTime.map((point) => {
                const totalDay = point.confirmedBookings + point.cancelledBookings;
                const heightPct = Math.max(12, Math.round((totalDay / maxDailyVolume) * 100));
                return (
                  <div
                    key={point.date}
                    className="group flex min-w-[2.5rem] flex-1 flex-col items-center gap-1.5"
                    title={`${point.date}: ${point.confirmedBookings} confirmed, ${point.cancelledBookings} cancelled (${formatMoney(point.revenue)})`}
                  >
                    <span className="text-[11px] font-medium tabular-nums text-[#667085]">
                      {totalDay}
                    </span>
                    <div className="flex h-28 w-full max-w-[2.25rem] items-end rounded-t-md bg-slate-100">
                      <div
                        className="w-full rounded-t-md bg-[#635BFF] transition-colors group-hover:bg-[#4F46E5]"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] tabular-nums text-[#667085]">
                      {point.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-base font-semibold text-[#101828]">Booking Status Distribution</h2>
          <p className="text-xs text-[#667085]">Confirmed vs. cancelled reservations</p>

          <div className="mt-5 space-y-4">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="bg-emerald-500"
                style={{ width: `${confirmedPct}%` }}
                aria-label={`Confirmed ${confirmedPct}%`}
              />
              <div
                className="bg-[#FF6B6B]"
                style={{ width: `${cancelledPct}%` }}
                aria-label={`Cancelled ${cancelledPct}%`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-100 bg-[#F7F8FC] p-3">
                <span className="text-xs font-medium text-[#667085]">Confirmed</span>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#101828]">
                  {charts.bookingStatusDistribution.confirmed}
                </p>
                <span className="text-xs text-emerald-700">{confirmedPct}% of bookings</span>
              </div>
              <div className="rounded-lg border border-slate-100 bg-[#F7F8FC] p-3">
                <span className="text-xs font-medium text-[#667085]">Cancelled</span>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#101828]">
                  {charts.bookingStatusDistribution.cancelled}
                </p>
                <span className="text-xs text-rose-700">{cancelledPct}% of bookings</span>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101828]">Event Popularity</h2>
              <Link
                to="/admin/events"
                className="text-xs font-semibold text-[#635BFF] hover:underline"
              >
                All events
              </Link>
            </div>
            {charts.eventPopularity.length === 0 ? (
              <p className="mt-3 text-sm text-[#667085]">No confirmed ticket sales yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {charts.eventPopularity.slice(0, 4).map((item) => {
                  const pct =
                    item.totalSeats > 0
                      ? Math.min(100, Math.round((item.ticketsSold / item.totalSeats) * 100))
                      : 0;
                  return (
                    <li key={item.eventId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[#1D2939]">{item.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-[#101828]">
                          {item.ticketsSold} sold · {formatMoney(item.revenue)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#635BFF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Recent activity panels */}
      <section className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Recent Registrations</h2>
            <Link
              to="/admin/users"
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              View users
            </Link>
          </div>
          {recent.users.length === 0 ? (
            <p className="mt-4 text-sm text-[#667085]">No users registered yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recent.users.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#1D2939]">{u.name}</p>
                    <p className="truncate text-xs text-[#667085]">{u.email}</p>
                  </div>
                  <Badge tone={u.role === 'ADMIN' ? 'navy' : 'neutral'}>{u.role}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Recent Bookings</h2>
            <Link
              to="/admin/bookings"
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              View bookings
            </Link>
          </div>
          {recent.bookings.length === 0 ? (
            <p className="mt-4 text-sm text-[#667085]">No bookings created yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recent.bookings.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#1D2939]">{b.event.name}</p>
                    <p className="truncate text-xs text-[#667085]">
                      {b.user.name} · {b.tickets} {b.tickets === 1 ? 'ticket' : 'tickets'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-semibold tabular-nums text-[#101828]">
                      {formatMoney(b.totalPrice)}
                    </p>
                    <Badge tone={b.status === 'CONFIRMED' ? 'success' : 'danger'}>{b.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">Recent Platform Activity</h2>
            <Link
              to="/admin/activity-logs"
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              View logs
            </Link>
          </div>
          {recent.activity.length === 0 ? (
            <p className="mt-4 text-sm text-[#667085]">No audit events recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recent.activity.map((entry) => (
                <li key={entry.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="violet">{entry.action}</Badge>
                    <span className="text-[#667085]">{formatDateTime(entry.createdAt)}</span>
                  </div>
                  <p className="mt-1 truncate text-[#1D2939]">
                    {entry.actor?.email ?? entry.actorEmail ?? 'System'} · {entry.entityType}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

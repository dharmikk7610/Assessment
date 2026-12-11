import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, RefreshCw, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { requireAdminApi } from '../../services/api';
import { extractApiError } from '../../services/apiClient';
import type {
  AdminBookingDetail,
  AdminBookingItem,
  AdminEventListItem,
  BookingStatus,
  PaginationMeta,
} from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';

const PAGE_LIMIT = 10;

export function AdminBookingsPage() {
  const { api } = useAuth();
  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [eventOptions, setEventOptions] = useState<AdminEventListItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [statusInput, setStatusInput] = useState<'' | BookingStatus>('');
  const [eventInput, setEventInput] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<{
    q: string;
    status: '' | BookingStatus;
    eventId: string;
    from: string;
    to: string;
  }>({ q: '', status: '', eventId: '', from: '', to: '' });

  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [detailBooking, setDetailBooking] = useState<AdminBookingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEscapeKey(Boolean(detailTargetId), () => setDetailTargetId(null));

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .listEvents({ page: 1, limit: 100, status: 'all' })
      .then((res) => {
        if (active) setEventOptions(res.data);
      })
      .catch(() => {
        // Non-fatal: table filtering still works if dropdown event options fail
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .listBookings({
        page,
        limit: PAGE_LIMIT,
        q: appliedFilters.q.trim() || undefined,
        status: appliedFilters.status || undefined,
        eventId: appliedFilters.eventId || undefined,
        from: appliedFilters.from
          ? new Date(`${appliedFilters.from}T00:00:00.000Z`).toISOString()
          : undefined,
        to: appliedFilters.to
          ? new Date(`${appliedFilters.to}T23:59:59.999Z`).toISOString()
          : undefined,
      })
      .then((res) => {
        if (!active) return;
        setBookings(res.data);
        setPagination(res.pagination);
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
  }, [api, page, appliedFilters, reloadNonce]);

  useEffect(() => {
    if (!detailTargetId) return;
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .getBookingById(detailTargetId)
      .then((res) => {
        if (!active) return;
        setDetailBooking(res.booking);
        setDetailError(null);
      })
      .catch((err) => {
        if (!active) return;
        setDetailError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, detailTargetId]);

  function openBookingDetail(id: string) {
    setDetailLoading(true);
    setDetailError(null);
    setDetailBooking(null);
    setDetailTargetId(id);
  }

  function handleApplyFilters(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedFilters({
      q: searchInput,
      status: statusInput,
      eventId: eventInput,
      from: fromInput,
      to: toInput,
    });
  }

  function handleResetFilters() {
    setSearchInput('');
    setStatusInput('');
    setEventInput('');
    setFromInput('');
    setToInput('');
    setLoading(true);
    setPage(1);
    setAppliedFilters({ q: '', status: '', eventId: '', from: '', to: '' });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Booking Management</h1>
        <p className="mt-0.5 text-sm text-[#667085]">
          Audit customer ticket reservations and immutable historical price snapshots.
        </p>
      </div>

      {error && (
        <Alert variant="error" title="Unable to load bookings">
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={reload}
              className="inline-flex items-center gap-1.5 rounded-md bg-rose-900 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          </div>
        </Alert>
      )}

      <form
        onSubmit={handleApplyFilters}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="lg:col-span-2">
          <label
            htmlFor="admin-bookings-search"
            className="block text-xs font-medium text-[#667085]"
          >
            Search bookings
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#667085]"
              aria-hidden="true"
            />
            <input
              id="admin-bookings-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Booking ID, customer, event..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-bookings-status"
            className="block text-xs font-medium text-[#667085]"
          >
            Status filter
          </label>
          <select
            id="admin-bookings-status"
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value as '' | BookingStatus)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          >
            <option value="">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-bookings-event"
            className="block text-xs font-medium text-[#667085]"
          >
            Event filter
          </label>
          <select
            id="admin-bookings-event"
            value={eventInput}
            onChange={(e) => setEventInput(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          >
            <option value="">All events</option>
            {eventOptions.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.eventCode} — {evt.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="admin-bookings-from" className="block text-xs font-medium text-[#667085]">
            Booked from
          </label>
          <input
            id="admin-bookings-from"
            type="date"
            value={fromInput}
            onChange={(e) => setFromInput(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          />
        </div>

        <div className="flex flex-col justify-between gap-2">
          <div>
            <label htmlFor="admin-bookings-to" className="block text-xs font-medium text-[#667085]">
              Booked to
            </label>
            <input
              id="admin-bookings-to"
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-[#101828] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D2939]"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1D2939] hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      {loading && bookings.length === 0 ? (
        <TableSkeleton rows={5} columns={7} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings match your filters"
          description="Try resetting your date range, status, or search filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-[#F7F8FC] text-xs font-semibold tracking-wide text-[#667085] uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Booking ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Customer
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tickets & Unit Price
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Total Snapshot
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Booked At
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F7F8FC]/60">
                    <td className="px-4 py-3.5 font-mono text-xs text-[#667085]">{b.id}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#101828]">{b.user.name}</p>
                      <p className="text-xs text-[#667085]">{b.user.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#1D2939]">{b.event.name}</p>
                      <p className="font-mono text-xs text-[#667085]">{b.event.eventCode}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums text-[#1D2939]">
                      <span className="font-semibold">{b.tickets}</span> ×{' '}
                      <span>{formatMoney(b.unitPrice)}</span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-[#101828]">
                      {formatMoney(b.totalPrice)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#667085]">
                      {formatDateTime(b.bookingDateTime)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={b.status === 'CONFIRMED' ? 'success' : 'danger'}>
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        aria-label={`Inspect booking ${b.id}`}
                        onClick={() => openBookingDetail(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1D2939] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      {detailTargetId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="booking-detail-title" className="text-lg font-bold text-[#101828]">
                  Booking Details
                </h2>
                <p className="font-mono text-xs text-[#667085]">{detailTargetId}</p>
              </div>
              <button
                type="button"
                aria-label="Close booking details"
                onClick={() => setDetailTargetId(null)}
                className="rounded-lg p-1 text-[#667085] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {detailLoading ? (
              <div className="mt-4">
                <TableSkeleton rows={3} columns={2} />
              </div>
            ) : detailError ? (
              <div className="mt-4">
                <Alert variant="error">{detailError}</Alert>
              </div>
            ) : (
              detailBooking && (
                <div className="mt-4 space-y-4">
                  <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#F7F8FC] p-4 text-xs">
                    <div>
                      <dt className="text-[#667085]">Customer</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {detailBooking.user.name}
                      </dd>
                      <dd className="text-[#667085]">{detailBooking.user.email}</dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Event</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {detailBooking.event.name}
                      </dd>
                      <dd className="text-[#667085]">{detailBooking.event.eventCode}</dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Snapshot vs Current Unit Price</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {formatMoney(detailBooking.unitPrice)} (now{' '}
                        {formatMoney(detailBooking.event.ticketPrice)})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Total Charged</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {formatMoney(detailBooking.totalPrice)} ({detailBooking.tickets} tickets)
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap justify-between gap-2 pt-2">
                    <Link
                      to={`/admin/users?userId=${detailBooking.user.id}`}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#635BFF] hover:bg-[#635BFF]/10"
                    >
                      View customer profile
                    </Link>
                    <Link
                      to={`/events/${detailBooking.event.id}`}
                      className="rounded-lg bg-[#101828] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D2939]"
                    >
                      Open event page
                    </Link>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

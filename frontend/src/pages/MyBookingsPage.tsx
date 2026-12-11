import { useEffect, useState } from 'react';
import { Calendar, MapPin, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import type { BookingItem, PaginationMeta } from '../types/api';
import { formatCurrency, formatDateTime } from '../utils/format';

export function MyBookingsPage() {
  const { api } = useAuth();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void api.bookings
      .listMine({ page, limit: 10 })
      .then((result) => {
        if (!active) return;
        setBookings(result.data);
        setPagination(result.pagination);
        setNowMs(Date.now());
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, page, refreshTick]);

  async function handleConfirmCancel(bookingId: string) {
    setError(null);
    setNotice(null);
    setCancellingId(bookingId);
    try {
      await api.bookings.cancel(bookingId);
      setConfirmingId(null);
      setNotice('Booking cancelled and seats restored.');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setCancellingId(null);
    }
  }

  function handlePageChange(nextPage: number) {
    setLoading(true);
    setPage(nextPage);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828] sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-[#667085]">
            Review your ticket reservations, locked price snapshots, and cancel eligible upcoming
            bookings.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#5249E5]"
        >
          <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
          Browse events
        </Link>
      </header>

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <Spinner label="Loading your bookings..." />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="When you book tickets for an event, your reservations will appear here."
          action={
            <Link
              to="/"
              className="inline-block rounded-lg bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5249E5]"
            >
              Browse events
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const eventStarted = new Date(booking.event.eventDateTime).getTime() <= nowMs;
            const canCancel = booking.status === 'CONFIRMED' && !eventStarted;
            const isConfirming = confirmingId === booking.id;
            const isCancelling = cancellingId === booking.id;

            return (
              <article
                key={booking.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={booking.status === 'CONFIRMED' ? 'success' : 'neutral'}>
                        {booking.status}
                      </Badge>
                      <span className="font-mono text-xs text-[#667085]">
                        {booking.event.eventCode}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-[#101828]">
                      <Link to={`/events/${booking.event.id}`} className="hover:text-[#635BFF]">
                        {booking.event.name}
                      </Link>
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#667085]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                        {booking.event.venue}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                        {formatDateTime(booking.event.eventDateTime)}
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#667085]">
                      {booking.tickets} ticket(s) × {formatCurrency(booking.unitPrice)}
                    </p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-[#101828]">
                      {formatCurrency(booking.totalPrice)}
                    </p>
                    <p className="text-xs text-[#667085]">
                      Booked {formatDateTime(booking.bookingDateTime)}
                    </p>
                  </div>
                </div>

                {canCancel && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {isConfirming ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm">
                        <span className="font-medium text-amber-900">
                          Are you sure you want to cancel this booking?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            disabled={isCancelling}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1D2939] hover:bg-slate-50"
                          >
                            Keep booking
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmCancel(booking.id)}
                            disabled={isCancelling}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                          >
                            {isCancelling ? 'Cancelling...' : 'Confirm cancellation'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(booking.id)}
                        className="rounded-lg border border-[#FF6B6B]/40 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Cancel booking
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          <Pagination pagination={pagination} onPageChange={handlePageChange} />
        </div>
      )}
    </div>
  );
}

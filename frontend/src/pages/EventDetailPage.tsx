import { useEffect, useState, type FormEvent } from 'react';
import { Armchair, ArrowLeft, Calendar, DollarSign, MapPin, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import type { BookingItem, EventItem } from '../types/api';
import { getEventArtwork } from '../utils/eventArtwork';
import { calculatePreviewTotal, formatCurrency, formatDateTime } from '../utils/format';
import { validateTicketCount } from '../utils/validation';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { api, isAuthenticated } = useAuth();
  const location = useLocation();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ticketsRaw, setTicketsRaw] = useState('1');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);
  const [isBooking, setIsBooking] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;

    void api.events
      .getById(id)
      .then((result) => {
        if (!active) return;
        setEvent(result.event);
        setNowMs(Date.now());
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, id]);

  async function refreshQuietly() {
    if (!id) return;
    try {
      const result = await api.events.getById(id);
      setEvent(result.event);
      setNowMs(Date.now());
    } catch {
      // Keep current event state if background refresh fails
    }
  }

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    if (!event) return;

    setBookingError(null);
    setConfirmedBooking(null);

    const validationErr = validateTicketCount(ticketsRaw, event.availableSeats);
    setTicketError(validationErr);
    if (validationErr) return;

    const quantity = Number(ticketsRaw);
    setIsBooking(true);
    try {
      const { booking } = await api.bookings.book(event.id, quantity);
      setConfirmedBooking(booking);
      await refreshQuietly();
    } catch (err) {
      const apiErr = extractApiError(err);
      setBookingError(apiErr.message);
      if (apiErr.status === 409) {
        await refreshQuietly();
      }
    } finally {
      setIsBooking(false);
    }
  }

  if (loading) {
    return <Spinner label="Loading event details..." />;
  }

  if (loadError || !event) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Alert variant="error">{loadError ?? 'Event not found.'}</Alert>
        <Link to="/" className="inline-block text-sm font-medium text-[#635BFF] hover:underline">
          Back to all events
        </Link>
      </div>
    );
  }

  const isPast = new Date(event.eventDateTime).getTime() <= nowMs;
  const isSoldOut = event.availableSeats === 0;
  const parsedQty = Number(ticketsRaw);
  const previewTotal = calculatePreviewTotal(
    event.ticketPrice,
    Number.isInteger(parsedQty) && parsedQty >= 1 ? parsedQty : 0,
  );
  const artwork = getEventArtwork(event.category);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#667085] hover:text-[#101828]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to events
      </Link>

      {/* Banner Cover */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="relative aspect-[21/9] max-h-72 w-full bg-[#101828]">
          <img src={artwork.src} alt={artwork.alt} className="h-full w-full object-cover" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="violet">{event.category}</Badge>
            <span className="font-mono text-xs text-[#667085]">{event.eventCode}</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#101828] sm:text-3xl">
            {event.name}
          </h1>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#667085]">
            {event.description}
          </p>

          <dl className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <div className="rounded-lg bg-[#F7F8FC] p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#667085] uppercase">
                <MapPin className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                Venue
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#101828]">{event.venue}</dd>
            </div>
            <div className="rounded-lg bg-[#F7F8FC] p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#667085] uppercase">
                <Calendar className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                Date &amp; time
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#101828]">
                {formatDateTime(event.eventDateTime)}
              </dd>
            </div>
            <div className="rounded-lg bg-[#F7F8FC] p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#667085] uppercase">
                <DollarSign className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                Ticket price
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#101828]">
                {formatCurrency(event.ticketPrice)}
              </dd>
            </div>
            <div className="rounded-lg bg-[#F7F8FC] p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#667085] uppercase">
                <Armchair className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
                Seat availability
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#101828]">
                {event.availableSeats} / {event.totalSeats} seats available
              </dd>
            </div>
          </dl>
        </section>

        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#101828]">Book tickets</h2>
            <ShieldCheck className="h-5 w-5 text-[#635BFF]" aria-hidden="true" />
          </div>

          {confirmedBooking && (
            <div className="mt-4">
              <Alert variant="success" title="Booking confirmed">
                Reserved {confirmedBooking.tickets} ticket(s) for{' '}
                {formatCurrency(confirmedBooking.totalPrice)}.{' '}
                <Link to="/bookings" className="font-semibold underline">
                  View my bookings
                </Link>
              </Alert>
            </div>
          )}

          {bookingError && (
            <div className="mt-4">
              <Alert variant="error">{bookingError}</Alert>
            </div>
          )}

          {isPast ? (
            <p className="mt-4 rounded-lg bg-slate-100 p-3.5 text-sm text-[#667085]">
              This event has already started. Ticket booking is closed.
            </p>
          ) : isSoldOut ? (
            <p className="mt-4 rounded-lg bg-[#FF6B6B]/12 p-3.5 text-sm font-medium text-rose-700">
              Sold out — no seats remaining for this event.
            </p>
          ) : !isAuthenticated ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-[#667085]">Sign in to reserve seats for this event.</p>
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="block w-full rounded-lg bg-[#635BFF] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#5249E5]"
              >
                Sign in to book
              </Link>
            </div>
          ) : (
            <form noValidate onSubmit={(e) => void handleBook(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="booking-tickets"
                  className="block text-sm font-medium text-[#1D2939]"
                >
                  Number of tickets
                </label>
                <input
                  id="booking-tickets"
                  type="number"
                  min={1}
                  max={event.availableSeats}
                  step={1}
                  value={ticketsRaw}
                  onChange={(e) => {
                    setTicketsRaw(e.target.value);
                    setTicketError(null);
                  }}
                  aria-invalid={Boolean(ticketError)}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
                />
                {ticketError && <p className="mt-1 text-xs text-rose-600">{ticketError}</p>}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-3.5 py-3 text-sm">
                <span className="text-[#667085]">Estimated total</span>
                <span
                  data-testid="booking-total"
                  className="text-base font-bold tabular-nums text-[#101828]"
                >
                  {formatCurrency(previewTotal)}
                </span>
              </div>

              <button
                type="submit"
                disabled={isBooking}
                className="w-full rounded-lg bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBooking ? 'Booking...' : 'Confirm booking'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}

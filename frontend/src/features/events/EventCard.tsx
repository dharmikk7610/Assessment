import { useState } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { EventItem } from '../../types/api';
import { getEventArtwork } from '../../utils/eventArtwork';
import { formatCurrency, formatDateTime } from '../../utils/format';

export function EventCard({ event }: { event: EventItem }) {
  const [renderedAtMs] = useState(() => Date.now());
  const isSoldOut = event.availableSeats === 0;
  const isPast = new Date(event.eventDateTime).getTime() <= renderedAtMs;
  const artwork = getEventArtwork(event.category);
  const fillPercent =
    event.totalSeats > 0
      ? Math.min(
          100,
          Math.round(((event.totalSeats - event.availableSeats) / event.totalSeats) * 100),
        )
      : 100;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#635BFF]/40 hover:shadow-md">
      <div className="relative aspect-video overflow-hidden bg-slate-100">
        <img src={artwork.src} alt={artwork.alt} className="h-full w-full object-cover" />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-[#101828] shadow-xs backdrop-blur-xs">
            {event.category}
          </span>
          <span className="rounded-full bg-[#101828]/85 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur-xs">
            {formatCurrency(event.ticketPrice)}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#667085]">{event.eventCode}</span>
            {isPast ? (
              <span className="font-medium text-[#667085]">Past event</span>
            ) : isSoldOut ? (
              <span className="font-semibold text-rose-600">Sold out</span>
            ) : (
              <span className="font-medium text-emerald-700">
                {event.availableSeats} / {event.totalSeats} seats
              </span>
            )}
          </div>

          <h2 className="mt-2 line-clamp-1 text-lg font-bold tracking-tight text-[#101828]">
            {event.name}
          </h2>
          <p className="mt-1 line-clamp-2 text-sm text-[#667085]">{event.description}</p>

          <div className="mt-4 space-y-1.5 text-xs text-[#667085]">
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#635BFF]" aria-hidden="true" />
              <span className="truncate font-medium text-[#1D2939]">{event.venue}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#635BFF]" aria-hidden="true" />
              <span>{formatDateTime(event.eventDateTime)}</span>
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${isSoldOut ? 'bg-[#FF6B6B]' : 'bg-[#635BFF]'}`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#667085]">Instant seat lock</span>
            <Link
              to={`/events/${event.id}`}
              className="rounded-lg bg-[#101828] px-3.5 py-2 text-xs font-semibold text-white transition group-hover:bg-[#635BFF]"
            >
              View details
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

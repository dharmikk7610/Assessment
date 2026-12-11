import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { CardSkeletonGrid } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { EventCard } from '../features/events/EventCard';
import { extractApiError } from '../services/apiClient';
import type { EventItem, EventSearchParams, PaginationMeta } from '../types/api';

interface FilterDraft {
  name: string;
  venue: string;
  category: string;
  minPrice: string;
  maxPrice: string;
  from: string;
  to: string;
  includePast: boolean;
}

const initialDraft: FilterDraft = {
  name: '',
  venue: '',
  category: '',
  minPrice: '',
  maxPrice: '',
  from: '',
  to: '',
  includePast: false,
};

const QUICK_CATEGORIES = ['', 'Music', 'Conference', 'Sports', 'Theater', 'Workshop'];

function hasSearchCriteria(draft: FilterDraft): boolean {
  return Boolean(
    draft.name.trim() ||
    draft.venue.trim() ||
    draft.category.trim() ||
    draft.minPrice.trim() ||
    draft.maxPrice.trim() ||
    draft.from ||
    draft.to,
  );
}

export function EventsPage() {
  const { api } = useAuth();
  const [draft, setDraft] = useState<FilterDraft>(initialDraft);
  const [applied, setApplied] = useState<FilterDraft>(initialDraft);
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 9,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const params: EventSearchParams = {
      page,
      limit: 9,
      includePast: applied.includePast,
    };

    const usingSearch = hasSearchCriteria(applied);
    if (usingSearch) {
      if (applied.name.trim()) params.name = applied.name.trim();
      if (applied.venue.trim()) params.venue = applied.venue.trim();
      if (applied.category.trim()) params.category = applied.category.trim();
      if (applied.minPrice.trim()) params.minPrice = Number(applied.minPrice);
      if (applied.maxPrice.trim()) params.maxPrice = Number(applied.maxPrice);
      if (applied.from) params.from = new Date(applied.from).toISOString();
      if (applied.to) params.to = new Date(applied.to).toISOString();
    }

    const request = usingSearch ? api.events.search(params) : api.events.list(params);
    void request
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
        setPagination(result.pagination);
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
  }, [api, applied, page]);

  function handleApply(e: FormEvent) {
    e.preventDefault();
    setFilterError(null);

    if (
      draft.minPrice.trim() &&
      draft.maxPrice.trim() &&
      Number(draft.minPrice) > Number(draft.maxPrice)
    ) {
      setFilterError('Minimum price cannot exceed maximum price.');
      return;
    }

    if (draft.from && draft.to && new Date(draft.from) > new Date(draft.to)) {
      setFilterError('Start date must be before or equal to end date.');
      return;
    }

    setLoading(true);
    setPage(1);
    setApplied(draft);
  }

  function handleCategoryPill(cat: string) {
    setFilterError(null);
    const nextDraft = { ...draft, category: cat };
    setDraft(nextDraft);
    setLoading(true);
    setPage(1);
    setApplied(nextDraft);
  }

  function handleReset() {
    setFilterError(null);
    setLoading(true);
    setDraft(initialDraft);
    setApplied(initialDraft);
    setPage(1);
  }

  function handlePageChange(nextPage: number) {
    setLoading(true);
    setPage(nextPage);
  }

  return (
    <div className="space-y-6">
      {/* Editorial Hero Discovery Section */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#101828] via-[#1B223C] to-[#2B256B] px-6 py-8 text-white shadow-sm sm:px-8 sm:py-10">
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-indigo-100">
            <Sparkles className="h-3.5 w-3.5 text-[#FF6B6B]" aria-hidden="true" />
            Live inventory · Instant booking confirmation
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Upcoming Events</h1>
          <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
            Discover concerts, conferences, sports matchups, and workshops. Guaranteed atomic seat
            locks with transparent snapshot pricing.
          </p>
        </div>

        <div className="relative z-10 mt-6 flex flex-wrap gap-2" aria-label="Quick categories">
          {QUICK_CATEGORIES.map((cat) => {
            const active = applied.category.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat || 'all'}
                type="button"
                onClick={() => handleCategoryPill(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#635BFF] text-white shadow-xs'
                    : 'bg-white/10 text-slate-100 hover:bg-white/20'
                }`}
              >
                {cat || 'All categories'}
              </button>
            );
          })}
        </div>
      </section>

      {/* Search & Multi-Facet Filter Bar */}
      <form
        onSubmit={handleApply}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#667085] uppercase">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
          Search & Filters
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="block text-xs font-medium text-[#1D2939]">
              Search by name
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#667085]"
                aria-hidden="true"
              />
              <input
                id="filter-name"
                type="text"
                placeholder="e.g. Rock Night"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="block w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-medium text-[#1D2939]">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              placeholder="e.g. City Arena"
              value={draft.venue}
              onChange={(e) => setDraft({ ...draft, venue: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-medium text-[#1D2939]">
              Category
            </label>
            <input
              id="filter-category"
              type="text"
              placeholder="e.g. Music"
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-min-price"
                className="block text-xs font-medium text-[#1D2939]"
              >
                Min price
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.minPrice}
                onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="block text-xs font-medium text-[#1D2939]"
              >
                Max price
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.maxPrice}
                onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-from" className="block text-xs font-medium text-[#1D2939]">
              From date
            </label>
            <input
              id="filter-from"
              type="datetime-local"
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-to" className="block text-xs font-medium text-[#1D2939]">
              To date
            </label>
            <input
              id="filter-to"
              type="datetime-local"
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-sm text-[#1D2939]">
              <input
                type="checkbox"
                checked={draft.includePast}
                onChange={(e) => setDraft({ ...draft, includePast: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#635BFF]"
              />
              Include past events
            </label>
          </div>

          <div className="flex items-end justify-end gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#1D2939] hover:bg-slate-50"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5]"
            >
              Apply filters
            </button>
          </div>
        </div>

        {filterError && (
          <div className="mt-3">
            <Alert variant="error">{filterError}</Alert>
          </div>
        )}
      </form>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <CardSkeletonGrid count={6} label="Loading events..." />
      ) : events.length === 0 ? (
        <EmptyState
          title="No events found"
          description="Try clearing or adjusting your search filters."
          action={
            hasSearchCriteria(applied) || applied.includePast ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101828] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D2939]"
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                Show upcoming events
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
          <Pagination pagination={pagination} onPageChange={handlePageChange} />
        </>
      )}
    </div>
  );
}

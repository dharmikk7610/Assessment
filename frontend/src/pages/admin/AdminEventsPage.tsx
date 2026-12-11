import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Pencil, Plus, RefreshCw, Search, TicketPlus, Trash2, X } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { requireAdminApi } from '../../services/api';
import { extractApiError } from '../../services/apiClient';
import type { AdminEventListItem, AdminEventStatusFilter, PaginationMeta } from '../../types/api';
import { getEventArtwork } from '../../utils/eventArtwork';
import {
  formatCurrency,
  formatDateTime,
  formatMoney,
  toLocalDateTimeInputValue,
} from '../../utils/format';
import { validateEventForm, type EventFormValues, type FieldErrors } from '../../utils/validation';

const PAGE_LIMIT = 10;

const emptyForm: EventFormValues = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  description: '',
  eventDateTime: '',
  ticketPrice: '',
  totalSeats: '',
};

export function AdminEventsPage() {
  const { api } = useAuth();
  const [events, setEvents] = useState<AdminEventListItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filter draft vs submitted query
  const [searchInput, setSearchInput] = useState('');
  const [statusInput, setStatusInput] = useState<AdminEventStatusFilter>('all');
  const [categoryInput, setCategoryInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<{
    q: string;
    status: AdminEventStatusFilter;
    category: string;
  }>({ q: '', status: 'all', category: '' });

  // Create/Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<EventFormValues>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail modal state
  const [detailEvent, setDetailEvent] = useState<AdminEventListItem | null>(null);

  // Add-seats modal state
  const [seatsTarget, setSeatsTarget] = useState<AdminEventListItem | null>(null);
  const [seatsInput, setSeatsInput] = useState('');
  const [seatsError, setSeatsError] = useState<string | null>(null);
  const [addingSeats, setAddingSeats] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<AdminEventListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEscapeKey(Boolean(detailEvent), () => setDetailEvent(null));
  useEscapeKey(formOpen && !saving, () => setFormOpen(false));
  useEscapeKey(Boolean(seatsTarget) && !addingSeats, () => setSeatsTarget(null));

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .listEvents({
        page,
        limit: PAGE_LIMIT,
        q: appliedFilters.q.trim() || undefined,
        status: appliedFilters.status,
        category: appliedFilters.category.trim() || undefined,
      })
      .then((res) => {
        if (!active) return;
        setEvents(res.data);
        setPagination(res.pagination);
        setNowMs(Date.now());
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

  function handleApplyFilters(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedFilters({ q: searchInput, status: statusInput, category: categoryInput });
  }

  function handleResetFilters() {
    setSearchInput('');
    setStatusInput('all');
    setCategoryInput('');
    setLoading(true);
    setPage(1);
    setAppliedFilters({ q: '', status: 'all', category: '' });
  }

  function openCreateModal() {
    setEditingId(null);
    setFormValues(emptyForm);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(item: AdminEventListItem) {
    setEditingId(item.id);
    setFormValues({
      eventCode: item.eventCode,
      name: item.name,
      venue: item.venue,
      category: item.category,
      description: item.description,
      eventDateTime: toLocalDateTimeInputValue(item.eventDateTime),
      ticketPrice: item.ticketPrice,
      totalSeats: String(item.totalSeats),
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveEvent(event: FormEvent) {
    event.preventDefault();
    const isEditing = Boolean(editingId);
    const errors = validateEventForm(formValues, isEditing);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    setFeedback(null);
    try {
      const isoDate = new Date(formValues.eventDateTime).toISOString();
      const basePayload = {
        eventCode: formValues.eventCode.trim().toUpperCase(),
        name: formValues.name.trim(),
        venue: formValues.venue.trim(),
        category: formValues.category.trim(),
        description: formValues.description.trim(),
        eventDateTime: isoDate,
        ticketPrice: Number(formValues.ticketPrice),
      };

      if (editingId) {
        const res = await api.events.update(editingId, basePayload);
        setFeedback(`Updated "${res.event.name}" successfully.`);
      } else {
        const res = await api.events.create({
          ...basePayload,
          totalSeats: Number(formValues.totalSeats),
        });
        setFeedback(`Created "${res.event.name}" (${res.event.eventCode}).`);
      }
      setFormOpen(false);
      reload();
    } catch (err) {
      const apiErr = extractApiError(err);
      setFormError(apiErr.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSeats(event: FormEvent) {
    event.preventDefault();
    if (!seatsTarget) return;

    const trimmed = seatsInput.trim();
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isInteger(parsed) || parsed < 1) {
      setSeatsError('Additional seats must be a positive whole number.');
      return;
    }

    setAddingSeats(true);
    setSeatsError(null);
    setFeedback(null);
    try {
      const res = await api.events.addSeats(seatsTarget.id, parsed);
      setFeedback(
        `Added ${parsed} seats to "${res.event.name}" (${res.event.availableSeats} available).`,
      );
      setSeatsTarget(null);
      setSeatsInput('');
      reload();
    } catch (err) {
      setSeatsError(extractApiError(err).message);
    } finally {
      setAddingSeats(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    setError(null);
    try {
      await api.events.remove(deleteTarget.id);
      setFeedback(`Deleted event "${deleteTarget.name}".`);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      setError(extractApiError(err).message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Events Management</h1>
          <p className="mt-0.5 text-sm text-[#667085]">
            Manage upcoming and past events, seat capacity, pricing, and event revenue.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create event
        </button>
      </div>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {error && (
        <Alert variant="error" title="Error loading or updating events">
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

      {/* Search & Filter bar */}
      <form
        onSubmit={handleApplyFilters}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label htmlFor="admin-events-search" className="block text-xs font-medium text-[#667085]">
            Search events
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#667085]"
              aria-hidden="true"
            />
            <input
              id="admin-events-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name or event code..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="admin-events-status" className="block text-xs font-medium text-[#667085]">
            Status filter
          </label>
          <select
            id="admin-events-status"
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value as AdminEventStatusFilter)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
          >
            <option value="all">All events</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past events</option>
            <option value="sold_out">Sold out</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-events-category"
            className="block text-xs font-medium text-[#667085]"
          >
            Category filter
          </label>
          <input
            id="admin-events-category"
            type="text"
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            placeholder="e.g. Music, Conference"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
          />
        </div>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-[#101828] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D2939]"
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#1D2939] hover:bg-slate-50"
          >
            Reset
          </button>
        </div>
      </form>

      {/* Events Table */}
      {loading && events.length === 0 ? (
        <TableSkeleton rows={5} columns={6} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No events match your filters"
          description="Try clearing search filters or create a new event to get started."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-lg bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5249E5]"
            >
              Create event
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-[#F7F8FC] text-xs font-semibold tracking-wide text-[#667085] uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Schedule & Venue
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Seats (Avail / Total)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Bookings & Revenue
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((item) => {
                  const isPast = new Date(item.eventDateTime).getTime() <= nowMs;
                  const isSoldOut = item.availableSeats === 0;
                  return (
                    <tr key={item.id} className="hover:bg-[#F7F8FC]/60">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={getEventArtwork(item.category).src}
                            alt=""
                            className="hidden h-10 w-16 shrink-0 rounded-md border border-slate-200 object-cover sm:block"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#101828]">{item.name}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs text-[#667085]">
                                {item.eventCode}
                              </span>
                              <Badge tone="violet">{item.category}</Badge>
                              {isPast ? (
                                <Badge tone="neutral">Past</Badge>
                              ) : isSoldOut ? (
                                <Badge tone="danger">Sold out</Badge>
                              ) : (
                                <Badge tone="success">Upcoming</Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#667085]">
                        <p className="font-medium text-[#1D2939]">
                          {formatDateTime(item.eventDateTime)}
                        </p>
                        <p className="mt-0.5">{item.venue}</p>
                      </td>
                      <td className="px-4 py-3.5 font-semibold tabular-nums text-[#101828]">
                        {formatCurrency(item.ticketPrice)}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-[#1D2939]">
                        {item.availableSeats} / {item.totalSeats}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums">
                        <p className="font-semibold text-[#101828]">
                          {formatMoney(item.bookingRevenue)}
                        </p>
                        <p className="mt-0.5 text-[#667085]">
                          {item.confirmedBookingsCount} bookings · {item.ticketsSold} tickets
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            aria-label={`View ${item.name}`}
                            onClick={() => setDetailEvent(item)}
                            className="rounded-lg border border-slate-200 p-2 text-[#667085] hover:bg-slate-50 hover:text-[#101828]"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${item.name}`}
                            disabled={isPast}
                            onClick={() => openEditModal(item)}
                            className="rounded-lg border border-slate-200 p-2 text-[#667085] hover:bg-slate-50 hover:text-[#101828] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Add seats to ${item.name}`}
                            disabled={isPast}
                            onClick={() => {
                              setSeatsTarget(item);
                              setSeatsInput('');
                              setSeatsError(null);
                            }}
                            className="rounded-lg border border-slate-200 p-2 text-[#635BFF] hover:bg-[#635BFF]/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <TicketPlus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      {detailEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-detail-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <img
              src={getEventArtwork(detailEvent.category).src}
              alt={getEventArtwork(detailEvent.category).alt}
              className="aspect-video w-full object-cover"
            />
            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#635BFF]">
                    {detailEvent.eventCode}
                  </span>
                  <h2 id="event-detail-modal-title" className="text-lg font-bold text-[#101828]">
                    {detailEvent.name}
                  </h2>
                </div>
                <Badge tone="violet">{detailEvent.category}</Badge>
              </div>
              <p className="text-sm text-[#667085]">{detailEvent.description}</p>
              <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#F7F8FC] p-3 text-xs">
                <div>
                  <dt className="text-[#667085]">Date & Time</dt>
                  <dd className="mt-0.5 font-semibold text-[#101828]">
                    {formatDateTime(detailEvent.eventDateTime)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Venue</dt>
                  <dd className="mt-0.5 font-semibold text-[#101828]">{detailEvent.venue}</dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Seats Available</dt>
                  <dd className="mt-0.5 font-semibold text-[#101828]">
                    {detailEvent.availableSeats} / {detailEvent.totalSeats}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Booking Revenue</dt>
                  <dd className="mt-0.5 font-semibold text-[#101828]">
                    {formatMoney(detailEvent.bookingRevenue)} ({detailEvent.ticketsSold} sold)
                  </dd>
                </div>
              </dl>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailEvent(null)}
                  className="rounded-lg bg-[#101828] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D2939]"
                >
                  Close details
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-form-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#101828]/50 p-4"
        >
          <form
            noValidate
            onSubmit={handleSaveEvent}
            className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="event-form-modal-title" className="text-lg font-bold text-[#101828]">
                {editingId ? 'Edit Event' : 'Create Event'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-[#667085] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div className="mt-4">
                <Alert variant="error">{formError}</Alert>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="evt-code" className="block text-xs font-medium text-[#1D2939]">
                  Event code
                </label>
                <input
                  id="evt-code"
                  type="text"
                  value={formValues.eventCode}
                  onChange={(e) => setFormValues({ ...formValues, eventCode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.eventCode && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventCode}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-name" className="block text-xs font-medium text-[#1D2939]">
                  Event name
                </label>
                <input
                  id="evt-name"
                  type="text"
                  value={formValues.name}
                  onChange={(e) => setFormValues({ ...formValues, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-venue" className="block text-xs font-medium text-[#1D2939]">
                  Venue
                </label>
                <input
                  id="evt-venue"
                  type="text"
                  value={formValues.venue}
                  onChange={(e) => setFormValues({ ...formValues, venue: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.venue && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.venue}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-category" className="block text-xs font-medium text-[#1D2939]">
                  Category
                </label>
                <input
                  id="evt-category"
                  type="text"
                  value={formValues.category}
                  onChange={(e) => setFormValues({ ...formValues, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.category && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.category}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-datetime" className="block text-xs font-medium text-[#1D2939]">
                  Date & time
                </label>
                <input
                  id="evt-datetime"
                  type="datetime-local"
                  value={formValues.eventDateTime}
                  onChange={(e) => setFormValues({ ...formValues, eventDateTime: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.eventDateTime && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDateTime}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-price" className="block text-xs font-medium text-[#1D2939]">
                  Ticket price ($)
                </label>
                <input
                  id="evt-price"
                  type="number"
                  step="0.01"
                  value={formValues.ticketPrice}
                  onChange={(e) => setFormValues({ ...formValues, ticketPrice: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.ticketPrice && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.ticketPrice}</p>
                )}
              </div>

              {!editingId && (
                <div className="sm:col-span-2">
                  <label htmlFor="evt-seats" className="block text-xs font-medium text-[#1D2939]">
                    Total seats
                  </label>
                  <input
                    id="evt-seats"
                    type="number"
                    value={formValues.totalSeats}
                    onChange={(e) => setFormValues({ ...formValues, totalSeats: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                  {fieldErrors.totalSeats && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.totalSeats}</p>
                  )}
                </div>
              )}

              <div className="sm:col-span-2">
                <label htmlFor="evt-desc" className="block text-xs font-medium text-[#1D2939]">
                  Description
                </label>
                <textarea
                  id="evt-desc"
                  rows={3}
                  value={formValues.description}
                  onChange={(e) => setFormValues({ ...formValues, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#1D2939]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5249E5] disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Save changes' : 'Save event'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Seats Modal */}
      {seatsTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-seats-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4"
        >
          <form
            noValidate
            onSubmit={handleAddSeats}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 id="add-seats-modal-title" className="text-base font-bold text-[#101828]">
              Add seats to {seatsTarget.name}
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Currently {seatsTarget.availableSeats} of {seatsTarget.totalSeats} seats available.
            </p>
            <div className="mt-4">
              <label
                htmlFor="additional-seats-input"
                className="block text-xs font-medium text-[#1D2939]"
              >
                Additional seats
              </label>
              <input
                id="additional-seats-input"
                type="number"
                value={seatsInput}
                onChange={(e) => setSeatsInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              {seatsError && <p className="mt-1 text-xs text-rose-600">{seatsError}</p>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSeatsTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-[#1D2939]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingSeats}
                className="rounded-lg bg-[#635BFF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5249E5] disabled:opacity-50"
              >
                {addingSeats ? 'Adding...' : 'Add seats'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.eventCode})? Events with existing bookings cannot be deleted.`
            : ''
        }
        confirmLabel="Confirm delete"
        busy={deleting}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

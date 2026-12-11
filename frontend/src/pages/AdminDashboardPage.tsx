import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import type { EventItem, PaginationMeta } from '../types/api';
import { formatCurrency, formatDateTime, toLocalDateTimeInputValue } from '../utils/format';
import { validateEventForm, type EventFormValues, type FieldErrors } from '../utils/validation';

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

export function AdminDashboardPage() {
  const { api } = useAuth();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormValues>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});
  const [addingSeatsId, setAddingSeatsId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void api.events
      .list({ page, limit: 20, includePast: true })
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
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

  function startEdit(event: EventItem) {
    setEditingId(event.id);
    setFieldErrors({});
    setError(null);
    setNotice(null);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      description: event.description,
      eventDateTime: toLocalDateTimeInputValue(event.eventDateTime),
      ticketPrice: event.ticketPrice,
      totalSeats: String(event.totalSeats),
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setFieldErrors({});
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const errors = validateEventForm(form, editingId !== null);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const common = {
        eventCode: form.eventCode.trim().toUpperCase(),
        name: form.name.trim(),
        venue: form.venue.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        eventDateTime: new Date(form.eventDateTime).toISOString(),
        ticketPrice: Number(form.ticketPrice),
      };

      if (editingId) {
        await api.events.update(editingId, common);
        setNotice('Event updated successfully.');
      } else {
        await api.events.create({ ...common, totalSeats: Number(form.totalSeats) });
        setNotice('Event created successfully.');
      }

      resetForm();
      setRefreshTick((t) => t + 1);
    } catch (err) {
      const apiErr = extractApiError(err);
      setError(apiErr.message);
      if (apiErr.details?.length) {
        const mapped: FieldErrors = {};
        for (const issue of apiErr.details) {
          mapped[issue.field] = issue.message;
        }
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddSeats(eventItem: EventItem) {
    setError(null);
    setNotice(null);
    const raw = (seatInputs[eventItem.id] ?? '').trim();
    const seats = Number(raw);
    if (!raw || !Number.isInteger(seats) || seats < 1 || seats > 1_000_000) {
      setError('Seats to add must be a whole number between 1 and 1,000,000.');
      return;
    }

    setAddingSeatsId(eventItem.id);
    try {
      await api.events.addSeats(eventItem.id, seats);
      setSeatInputs((prev) => ({ ...prev, [eventItem.id]: '' }));
      setNotice(`Added ${seats} seat(s) to ${eventItem.name}.`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setAddingSeatsId(null);
    }
  }

  async function handleConfirmDelete(eventId: string) {
    setError(null);
    setNotice(null);
    setDeletingId(eventId);
    try {
      await api.events.remove(eventId);
      setConfirmDeleteId(null);
      if (editingId === eventId) {
        resetForm();
      }
      setNotice('Event deleted.');
      if (events.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        setRefreshTick((t) => t + 1);
      }
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setDeletingId(null);
    }
  }

  function handlePageChange(nextPage: number) {
    setLoading(true);
    setPage(nextPage);
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Admin Event Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create events, update event details, add capacity, or remove unbooked events.
        </p>
      </header>

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            {editingId ? 'Edit event' : 'Create new event'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="admin-code" className="block text-sm font-medium text-slate-700">
              Event code
            </label>
            <input
              id="admin-code"
              type="text"
              placeholder="EVT-001"
              value={form.eventCode}
              onChange={(e) => setForm({ ...form, eventCode: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.eventCode && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventCode}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-name" className="block text-sm font-medium text-slate-700">
              Event name
            </label>
            <input
              id="admin-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="admin-venue" className="block text-sm font-medium text-slate-700">
              Venue
            </label>
            <input
              id="admin-venue"
              type="text"
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.venue && <p className="mt-1 text-xs text-rose-600">{fieldErrors.venue}</p>}
          </div>

          <div>
            <label htmlFor="admin-category" className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <input
              id="admin-category"
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.category && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.category}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-datetime" className="block text-sm font-medium text-slate-700">
              Date &amp; time
            </label>
            <input
              id="admin-datetime"
              type="datetime-local"
              value={form.eventDateTime}
              onChange={(e) => setForm({ ...form, eventDateTime: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.eventDateTime && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDateTime}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="admin-price" className="block text-sm font-medium text-slate-700">
                Ticket price
              </label>
              <input
                id="admin-price"
                type="number"
                min="0"
                step="0.01"
                value={form.ticketPrice}
                onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
              {fieldErrors.ticketPrice && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.ticketPrice}</p>
              )}
            </div>

            {!editingId && (
              <div>
                <label htmlFor="admin-seats" className="block text-sm font-medium text-slate-700">
                  Total seats
                </label>
                <input
                  id="admin-seats"
                  type="number"
                  min="1"
                  step="1"
                  value={form.totalSeats}
                  onChange={(e) => setForm({ ...form, totalSeats: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
                {fieldErrors.totalSeats && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.totalSeats}</p>
                )}
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="admin-description" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="admin-description"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
            )}
          </div>

          <div className="flex justify-end sm:col-span-2">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : editingId ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">All events</h2>

        {loading ? (
          <Spinner label="Loading managed events..." />
        ) : events.length === 0 ? (
          <EmptyState
            title="No events created yet"
            description="Use the form above to create your first event."
          />
        ) : (
          <div className="space-y-3">
            {events.map((item) => {
              const isPast = new Date(item.eventDateTime).getTime() <= nowMs;
              const isAddingSeats = addingSeatsId === item.id;
              const isDeleting = deletingId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{item.eventCode}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {item.category}
                        </span>
                        {isPast && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                            Past event
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-base font-bold text-slate-900">{item.name}</h3>
                      <p className="text-sm text-slate-600">
                        {item.venue} · {formatDateTime(item.eventDateTime)} ·{' '}
                        {formatCurrency(item.ticketPrice)}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        Seats: {item.availableSeats} available / {item.totalSeats} total
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`add-seats-${item.id}`} className="sr-only">
                        Add seats for {item.name}
                      </label>
                      <input
                        id={`add-seats-${item.id}`}
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Seats"
                        disabled={isPast || isAddingSeats}
                        value={seatInputs[item.id] ?? ''}
                        onChange={(e) =>
                          setSeatInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm disabled:cursor-not-allowed disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={isPast || isAddingSeats}
                        onClick={() => void handleAddSeats(item)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isAddingSeats ? 'Adding...' : '+ Add seats'}
                      </button>
                      <button
                        type="button"
                        disabled={isPast}
                        onClick={() => startEdit(item)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Edit
                      </button>
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDelete(item.id)}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}

            <Pagination pagination={pagination} onPageChange={handlePageChange} />
          </div>
        )}
      </section>
    </div>
  );
}

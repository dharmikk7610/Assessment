import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { requireAdminApi } from '../../services/api';
import { extractApiError } from '../../services/apiClient';
import type { AuditAction, AuditEntityType, AuditLogItem, PaginationMeta } from '../../types/api';
import { formatDateTime } from '../../utils/format';

const PAGE_LIMIT = 15;

const ACTIONS: AuditAction[] = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'USER_REGISTERED',
  'EVENT_CREATED',
  'EVENT_UPDATED',
  'EVENT_DELETED',
  'SEATS_ADDED',
  'BOOKING_CREATED',
  'BOOKING_CANCELLED',
];

const ENTITY_TYPES: AuditEntityType[] = ['AUTH', 'USER', 'EVENT', 'BOOKING'];

function actionTone(action: AuditAction): 'success' | 'danger' | 'violet' | 'warning' {
  if (action === 'LOGIN_FAILED' || action === 'EVENT_DELETED' || action === 'BOOKING_CANCELLED') {
    return 'danger';
  }
  if (action === 'LOGIN_SUCCESS' || action === 'USER_REGISTERED' || action === 'BOOKING_CREATED') {
    return 'success';
  }
  if (action === 'SEATS_ADDED') {
    return 'warning';
  }
  return 'violet';
}

export function AdminActivityLogsPage() {
  const { api } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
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

  const [actionInput, setActionInput] = useState<'' | AuditAction>('');
  const [entityInput, setEntityInput] = useState<'' | AuditEntityType>('');
  const [actorIdInput, setActorIdInput] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<{
    action: '' | AuditAction;
    entityType: '' | AuditEntityType;
    actorId: string;
    from: string;
    to: string;
  }>({ action: '', entityType: '', actorId: '', from: '', to: '' });

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .listActivityLogs({
        page,
        limit: PAGE_LIMIT,
        action: appliedFilters.action || undefined,
        entityType: appliedFilters.entityType || undefined,
        actorId: appliedFilters.actorId.trim() || undefined,
        from: appliedFilters.from
          ? new Date(`${appliedFilters.from}T00:00:00.000Z`).toISOString()
          : undefined,
        to: appliedFilters.to
          ? new Date(`${appliedFilters.to}T23:59:59.999Z`).toISOString()
          : undefined,
      })
      .then((res) => {
        if (!active) return;
        setLogs(res.data);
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

  function handleApplyFilters(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedFilters({
      action: actionInput,
      entityType: entityInput,
      actorId: actorIdInput,
      from: fromInput,
      to: toInput,
    });
  }

  function handleResetFilters() {
    setActionInput('');
    setEntityInput('');
    setActorIdInput('');
    setFromInput('');
    setToInput('');
    setLoading(true);
    setPage(1);
    setAppliedFilters({ action: '', entityType: '', actorId: '', from: '', to: '' });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Activity & Login Logs</h1>
        <p className="mt-0.5 text-sm text-[#667085]">
          Append-only security and operational audit trail across authentication, events, and
          bookings.
        </p>
      </div>

      {error && (
        <Alert variant="error" title="Unable to load activity logs">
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
        <div>
          <label htmlFor="log-action-filter" className="block text-xs font-medium text-[#667085]">
            Action filter
          </label>
          <select
            id="log-action-filter"
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value as '' | AuditAction)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          >
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="log-entity-filter" className="block text-xs font-medium text-[#667085]">
            Entity filter
          </label>
          <select
            id="log-entity-filter"
            value={entityInput}
            onChange={(e) => setEntityInput(e.target.value as '' | AuditEntityType)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          >
            <option value="">All entities</option>
            {ENTITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="log-actor-filter" className="block text-xs font-medium text-[#667085]">
            Actor ID (UUID)
          </label>
          <input
            id="log-actor-filter"
            type="text"
            value={actorIdInput}
            onChange={(e) => setActorIdInput(e.target.value)}
            placeholder="Optional user UUID..."
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          />
        </div>

        <div>
          <label htmlFor="log-from-filter" className="block text-xs font-medium text-[#667085]">
            From date
          </label>
          <input
            id="log-from-filter"
            type="date"
            value={fromInput}
            onChange={(e) => setFromInput(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          />
        </div>

        <div>
          <label htmlFor="log-to-filter" className="block text-xs font-medium text-[#667085]">
            To date
          </label>
          <input
            id="log-to-filter"
            type="date"
            value={toInput}
            onChange={(e) => setToInput(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939]"
          />
        </div>

        <div className="flex items-end gap-2">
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
      </form>

      {loading && logs.length === 0 ? (
        <TableSkeleton rows={6} columns={5} />
      ) : logs.length === 0 ? (
        <EmptyState
          title="No activity logs match your filters"
          description="Try clearing your action, entity, or date filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-[#F7F8FC] text-xs font-semibold tracking-wide text-[#667085] uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Timestamp
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Actor
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Entity
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Metadata
                  </th>
                  <th scope="col" className="px-4 py-3">
                    IP Address
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F7F8FC]/60">
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap text-[#667085]">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold text-[#101828]">
                        {entry.actor?.name ?? entry.actorEmail ?? 'Anonymous'}
                      </p>
                      {entry.actor && <p className="text-[#667085]">{entry.actor.email}</p>}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={actionTone(entry.action)}>{entry.action}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-semibold text-[#1D2939]">{entry.entityType}</span>
                      {entry.entityId && (
                        <p className="font-mono text-[11px] text-[#667085]">{entry.entityId}</p>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3.5 font-mono text-[11px] text-[#667085]">
                      <span className="line-clamp-2">
                        {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#667085]">
                      {entry.ipAddress ?? '—'}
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
    </div>
  );
}

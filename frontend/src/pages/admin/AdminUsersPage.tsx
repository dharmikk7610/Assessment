import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, RefreshCw, Search, Shield, User as UserIcon, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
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
  AdminUserDetail,
  AdminUserSummary,
  BookingItem,
  PaginationMeta,
  UserRole,
} from '../../types/api';
import { formatDateTime, formatMoney } from '../../utils/format';

const PAGE_LIMIT = 10;

export function AdminUsersPage() {
  const { api } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlUserId = searchParams.get('userId');

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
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
  const [roleInput, setRoleInput] = useState<'' | UserRole>('');
  const [appliedFilters, setAppliedFilters] = useState<{ q: string; role: '' | UserRole }>({
    q: '',
    role: '',
  });

  // Detail modal state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(urlUserId);
  const [detailUser, setDetailUser] = useState<AdminUserDetail | null>(null);
  const [detailBookings, setDetailBookings] = useState<BookingItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const adminApi = requireAdminApi(api);
    adminApi
      .listUsers({
        page,
        limit: PAGE_LIMIT,
        q: appliedFilters.q.trim() || undefined,
        role: appliedFilters.role || undefined,
      })
      .then((res) => {
        if (!active) return;
        setUsers(res.data);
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
    if (!selectedUserId) return;
    let active = true;
    const adminApi = requireAdminApi(api);
    Promise.all([
      adminApi.getUserById(selectedUserId),
      adminApi.getUserBookings(selectedUserId, { page: 1, limit: PAGE_LIMIT }),
    ])
      .then(([userRes, bookingsRes]) => {
        if (!active) return;
        setDetailUser(userRes.user);
        setDetailBookings(bookingsRes.data);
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
  }, [api, selectedUserId]);

  function openUserDetail(id: string) {
    setDetailLoading(true);
    setDetailError(null);
    setDetailUser(null);
    setDetailBookings([]);
    setSelectedUserId(id);
  }

  const closeUserDetail = useCallback(() => {
    setSelectedUserId(null);
    setDetailUser(null);
    setDetailBookings([]);
    if (searchParams.has('userId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('userId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEscapeKey(Boolean(selectedUserId), closeUserDetail);

  function handleApplyFilters(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedFilters({ q: searchInput, role: roleInput });
  }

  function handleResetFilters() {
    setSearchInput('');
    setRoleInput('');
    setLoading(true);
    setPage(1);
    setAppliedFilters({ q: '', role: '' });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#101828]">User Management</h1>
        <p className="mt-0.5 text-sm text-[#667085]">
          Inspect registered customer and administrator accounts along with booking activity.
        </p>
      </div>

      {error && (
        <Alert variant="error" title="Unable to load users">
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
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3"
      >
        <div>
          <label htmlFor="admin-users-search" className="block text-xs font-medium text-[#667085]">
            Search users
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#667085]"
              aria-hidden="true"
            />
            <input
              id="admin-users-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name or email address..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="admin-users-role" className="block text-xs font-medium text-[#667085]">
            Role filter
          </label>
          <select
            id="admin-users-role"
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value as '' | UserRole)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1D2939] focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
          >
            <option value="">All roles</option>
            <option value="USER">Customer (USER)</option>
            <option value="ADMIN">Administrator (ADMIN)</option>
          </select>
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

      {loading && users.length === 0 ? (
        <TableSkeleton rows={5} columns={5} />
      ) : users.length === 0 ? (
        <EmptyState
          title="No users match your search"
          description="Try clearing search filters to view all platform accounts."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-[#F7F8FC] text-xs font-semibold tracking-wide text-[#667085] uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    User ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Full Name & Email
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Registered
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Bookings
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F7F8FC]/60">
                    <td className="px-4 py-3.5 font-mono text-xs text-[#667085]">{u.id}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#101828]">{u.name}</p>
                      <p className="text-xs text-[#667085]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={u.role === 'ADMIN' ? 'navy' : 'violet'}>
                        {u.role === 'ADMIN' ? (
                          <Shield className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <UserIcon className="h-3 w-3" aria-hidden="true" />
                        )}
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#667085]">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-[#101828]">
                      {u.bookingsCount}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        aria-label={`View ${u.name}`}
                        onClick={() => openUserDetail(u.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1D2939] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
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

      {/* User Detail & Booking History Modal */}
      {selectedUserId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#101828]/50 p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="user-detail-title" className="text-lg font-bold text-[#101828]">
                  {detailUser ? detailUser.name : 'Account Details'}
                </h2>
                <p className="text-xs text-[#667085]">ID: {selectedUserId}</p>
              </div>
              <button
                type="button"
                aria-label="Close user details"
                onClick={closeUserDetail}
                className="rounded-lg p-1 text-[#667085] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {detailLoading ? (
              <div className="mt-4">
                <TableSkeleton rows={3} columns={4} />
              </div>
            ) : detailError ? (
              <div className="mt-4">
                <Alert variant="error">{detailError}</Alert>
              </div>
            ) : (
              detailUser && (
                <div className="mt-4 space-y-5">
                  <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#F7F8FC] p-4 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-[#667085]">Email</dt>
                      <dd className="mt-0.5 truncate font-semibold text-[#101828]">
                        {detailUser.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Role</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">{detailUser.role}</dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Confirmed Bookings</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {detailUser.confirmedBookingsCount} / {detailUser.bookingsCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Total Confirmed Spend</dt>
                      <dd className="mt-0.5 font-semibold text-[#101828]">
                        {formatMoney(detailUser.totalSpent)}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <h3 className="text-sm font-semibold text-[#101828]">Booking History</h3>
                    {detailBookings.length === 0 ? (
                      <p className="mt-2 rounded-lg border border-slate-100 bg-[#F7F8FC] p-4 text-center text-xs text-[#667085]">
                        This account has not placed any bookings.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {detailBookings.map((b) => (
                          <li
                            key={b.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#101828]">{b.event.name}</p>
                              <p className="text-[#667085]">
                                {b.event.eventCode} · {b.tickets}{' '}
                                {b.tickets === 1 ? 'ticket' : 'tickets'} ·{' '}
                                {formatDateTime(b.bookingDateTime)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold tabular-nums text-[#101828]">
                                {formatMoney(b.totalPrice)}
                              </span>
                              <Badge tone={b.status === 'CONFIRMED' ? 'success' : 'danger'}>
                                {b.status}
                              </Badge>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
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

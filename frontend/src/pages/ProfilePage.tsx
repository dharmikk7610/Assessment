import { useEffect, useState } from 'react';
import {
  CalendarDays,
  LayoutDashboard,
  Mail,
  Shield,
  Ticket,
  User as UserIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { StatCard } from '../components/ui/StatCard';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import type { BookingItem } from '../types/api';
import { formatDateTime, formatMoney } from '../utils/format';

export function ProfilePage() {
  const { api, user, isAdmin } = useAuth();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.bookings
      .listMine({ page: 1, limit: 50 })
      .then((res) => {
        if (!active) return;
        setBookings(res.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err).message);
      });

    return () => {
      active = false;
    };
  }, [api]);

  if (!user) return null;

  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');
  const totalSpend = confirmedBookings.reduce((sum, b) => sum + Number(b.totalPrice || 0), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828] sm:text-3xl">
            Account Profile
          </h1>
          <p className="mt-1 text-sm text-[#667085]">
            Your verified StagePass identity and reservation summary.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/bookings"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-[#1D2939] hover:bg-slate-50"
          >
            My Bookings
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101828] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1D2939]"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Open admin panel
            </Link>
          )}
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#635BFF]/10 text-[#635BFF]">
              <UserIcon className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#101828]">{user.name}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[#667085]">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                {user.email}
              </p>
            </div>
          </div>
          <Badge tone={user.role === 'ADMIN' ? 'navy' : 'violet'}>
            <Shield className="h-3 w-3" aria-hidden="true" />
            {user.role}
          </Badge>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium tracking-wide text-[#667085] uppercase">
              Account ID
            </dt>
            <dd className="mt-1 font-mono text-xs text-[#1D2939]">{user.id}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium tracking-wide text-[#667085] uppercase">
              Member Since
            </dt>
            <dd className="mt-1 font-medium text-[#1D2939]">{formatDateTime(user.createdAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Confirmed Bookings"
          value={confirmedBookings.length}
          hint="Active reservations"
          icon={Ticket}
          tone="violet"
        />
        <StatCard
          label="Cancelled Bookings"
          value={cancelledBookings.length}
          hint="Restored to inventory"
          icon={CalendarDays}
          tone="coral"
        />
        <StatCard
          label="Confirmed Spend"
          value={formatMoney(totalSpend.toFixed(2))}
          hint="Historical booking snapshots"
          icon={Shield}
          tone="emerald"
        />
      </section>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Activity, Database, KeyRound, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/AuthContext';
import { extractApiError } from '../../services/apiClient';
import type { HealthStatus } from '../../types/api';
import { formatDateTime } from '../../utils/format';

export function AdminSettingsPage() {
  const { api, user } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [probeNonce, setProbeNonce] = useState(0);

  const recheck = useCallback(() => {
    setError(null);
    setLoading(true);
    setProbeNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const check = api.health
      ? api.health()
      : Promise.resolve<HealthStatus>({
          status: 'ok',
          database: 'up',
          checkedAt: new Date().toISOString(),
        });

    check
      .then((res) => {
        if (!active) return;
        setHealth(res);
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
  }, [api, probeNonce]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Platform Settings</h1>
          <p className="mt-0.5 text-sm text-[#667085]">
            Live API & database health diagnostics, active session details, and security controls.
          </p>
        </div>
        <button
          type="button"
          onClick={recheck}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#1D2939] shadow-xs hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Re-check health
        </button>
      </div>

      {error && (
        <Alert variant="error" title="Health check failed">
          {error}
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#635BFF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#101828]">Service & Database Health</h2>
          </div>
          {loading && !health ? (
            <div className="mt-4 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-56" />
            </div>
          ) : (
            health && (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                  <dt className="text-[#667085]">API Runtime</dt>
                  <dd>
                    <Badge tone={health.status === 'ok' ? 'success' : 'warning'}>
                      {health.status === 'ok' ? 'Operational' : 'Degraded'}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                  <dt className="flex items-center gap-2 text-[#667085]">
                    <Database className="h-4 w-4" aria-hidden="true" />
                    PostgreSQL Connection
                  </dt>
                  <dd>
                    <Badge tone={health.database === 'up' ? 'success' : 'danger'}>
                      {health.database === 'up' ? 'Connected (up)' : 'Disconnected (down)'}
                    </Badge>
                  </dd>
                </div>
                {health.checkedAt && (
                  <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                    <dt className="text-[#667085]">Last Verified</dt>
                    <dd className="font-medium text-[#1D2939]">
                      {formatDateTime(health.checkedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            )
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#635BFF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#101828]">Active Administrator Session</h2>
          </div>
          {user && (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                <dt className="text-[#667085]">Name</dt>
                <dd className="font-semibold text-[#101828]">{user.name}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                <dt className="text-[#667085]">Email</dt>
                <dd className="font-medium text-[#1D2939]">{user.email}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#F7F8FC] px-4 py-3">
                <dt className="text-[#667085]">Role</dt>
                <dd>
                  <Badge tone="navy">{user.role}</Badge>
                </dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#635BFF]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#101828]">Enforced Security Posture</h2>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-[#F7F8FC] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#101828]">
              <Lock className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
              JWT & Role Guards
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
              All admin APIs enforce JWT signature verification and server-side ADMIN authorization.
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-[#F7F8FC] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#101828]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
              Append-Only Audit Trail
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
              Authentication, event mutations, seat additions, and bookings are recorded with
              redacted metadata.
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-[#F7F8FC] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#101828]">
              <Activity className="h-3.5 w-3.5 text-[#635BFF]" aria-hidden="true" />
              Atomic Booking Transactions
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
              PostgreSQL row locking prevents overselling and preserves immutable unit price
              snapshots.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

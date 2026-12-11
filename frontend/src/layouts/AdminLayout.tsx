import { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface AdminNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/events', label: 'Events', icon: CalendarDays },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/bookings', label: 'Bookings', icon: Ticket },
  { to: '/admin/activity-logs', label: 'Activity Logs', icon: Activity },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

function resolvePageLabel(pathname: string): string {
  if (pathname === '/admin' || pathname === '/admin/') return 'Overview';
  if (pathname.startsWith('/admin/events')) return 'Events';
  if (pathname.startsWith('/admin/users')) return 'Users';
  if (pathname.startsWith('/admin/bookings')) return 'Bookings';
  if (pathname.startsWith('/admin/activity-logs')) return 'Activity Logs';
  if (pathname.startsWith('/admin/settings')) return 'Settings';
  return 'Overview';
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pageLabel = resolvePageLabel(location.pathname);

  function handleLogout() {
    logout();
    navigate('/');
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-[#635BFF] text-white shadow-xs'
        : 'text-slate-300 hover:bg-white/8 hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#101828] px-4 py-5 text-white">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/admin" className="flex items-center gap-2.5 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#635BFF]">
              <ShieldCheck className="h-4 w-4 text-white" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">StagePass Admin</span>
          </Link>
          <button
            type="button"
            aria-label="Close admin menu"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={navLinkClass}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>View storefront</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8FC] text-[#1D2939]">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Dismiss admin menu"
            onClick={() => setSidebarOpen(false)}
            className="flex-1 bg-[#101828]/50"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-slate-200 bg-white px-4 py-3.5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open admin menu"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-slate-300 p-2 text-[#1D2939] hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div>
                <nav
                  aria-label="Breadcrumb"
                  className="flex items-center gap-1.5 text-xs text-[#667085]"
                >
                  <span>Admin</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="font-medium text-[#1D2939]">{pageLabel}</span>
                </nav>
                <h1 className="text-lg font-bold text-[#101828] sm:text-xl">{pageLabel}</h1>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-semibold text-[#101828]">{user?.name ?? 'Admin'}</p>
                <p className="text-xs text-[#667085]">{user?.email}</p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#635BFF]/10 text-xs font-bold text-[#635BFF]">
                {(user?.name ?? 'A').slice(0, 1).toUpperCase()}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

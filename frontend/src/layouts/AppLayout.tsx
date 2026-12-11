import { useState } from 'react';
import { Calendar, LogOut, Menu, Shield, Ticket, User as UserIcon, X } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function AppLayout() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  function handleLogout() {
    logout();
    setMenuOpen(false);
    navigate('/');
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-[#635BFF]/10 text-[#635BFF]'
        : 'text-[#1D2939] hover:bg-slate-100 hover:text-[#101828]'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FC] text-[#1D2939]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            aria-label="Event Ticket Booking"
            className="flex items-center gap-2.5 text-[#101828]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#635BFF] text-white shadow-xs">
              <Ticket className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">StagePass</span>
          </Link>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#1D2939] sm:hidden"
          >
            {menuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Menu</span>
          </button>

          <nav aria-label="Main navigation" className="hidden items-center gap-1.5 sm:flex">
            <NavLink to="/" end className={navLinkClass}>
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Events
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/bookings" className={navLinkClass}>
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  My Bookings
                </NavLink>
                <NavLink to="/profile" className={navLinkClass}>
                  <UserIcon className="h-4 w-4" aria-hidden="true" />
                  Profile
                </NavLink>
              </>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                <Shield className="h-4 w-4" aria-hidden="true" />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="hidden items-center gap-3 sm:flex">
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-[#1D2939] hover:bg-slate-100"
                >
                  <span className="font-medium">{user?.name}</span>
                  <span className="rounded-md bg-[#101828]/8 px-1.5 py-0.5 text-[11px] font-semibold text-[#101828]">
                    {user?.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-[#1D2939] hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#1D2939] hover:bg-slate-100"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-[#635BFF] px-3.5 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5]"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>

        {menuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="flex flex-col gap-1 border-t border-slate-200 bg-white px-4 py-3 sm:hidden"
          >
            <NavLink to="/" end className={navLinkClass} onClick={() => setMenuOpen(false)}>
              Events
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/bookings" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  My Bookings
                </NavLink>
                <NavLink to="/profile" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  Profile
                </NavLink>
              </>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                Admin
              </NavLink>
            )}
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-left text-sm font-medium text-[#1D2939]"
              >
                Log out ({user?.name})
              </button>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-center text-sm font-medium text-[#1D2939]"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg bg-[#635BFF] px-3 py-1.5 text-center text-sm font-semibold text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-[#667085] sm:px-6">
          <span className="font-medium text-[#1D2939]">
            StagePass · Instant Seat Reservation Platform
          </span>
          <span>Atomic booking consistency · Historical snapshot pricing</span>
        </div>
      </footer>
    </div>
  );
}

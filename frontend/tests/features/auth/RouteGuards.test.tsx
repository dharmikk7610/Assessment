import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRoute, ProtectedRoute } from '../../../src/components/RouteGuards';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import type { AppApi } from '../../../src/services/api';
import type { User, UserRole } from '../../../src/types/api';

function makeToken(role: UserRole): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'u-1', role, exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

function seedSession(role: UserRole) {
  const user: User = {
    id: 'u-1',
    name: role === 'ADMIN' ? 'Admin' : 'Asha',
    email: `${role.toLowerCase()}@example.com`,
    role,
    createdAt: '2030-01-01T00:00:00.000Z',
  };
  localStorage.setItem('etb_auth_session', JSON.stringify({ token: makeToken(role), user }));
}

const dummyApi = {
  auth: { register: vi.fn(), login: vi.fn() },
  events: {} as AppApi['events'],
  bookings: {} as AppApi['bookings'],
} as AppApi;

function renderRoutes(initialPath: string) {
  render(
    <AuthProvider api={dummyApi}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/" element={<div>Events Home</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/bookings" element={<div>My Bookings Page</div>} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<div>Admin Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('RouteGuards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated visitors from protected routes to /login', () => {
    renderRoutes('/bookings');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors from admin routes to /login', () => {
    renderRoutes('/admin');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('allows authenticated users into protected routes', () => {
    seedSession('USER');
    renderRoutes('/bookings');
    expect(screen.getByText('My Bookings Page')).toBeInTheDocument();
  });

  it('blocks normal USER accounts from admin routes', () => {
    seedSession('USER');
    renderRoutes('/admin');
    expect(screen.queryByText('Admin Dashboard')).not.toBeInTheDocument();
    expect(screen.getByText(/access denied|not authorized|events home/i)).toBeInTheDocument();
  });

  it('allows ADMIN accounts into admin routes', () => {
    seedSession('ADMIN');
    renderRoutes('/admin');
    expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { AdminLayout } from '../../src/layouts/AdminLayout';
import type { AppApi } from '../../src/services/api';
import type { User } from '../../src/types/api';

function seedAdmin() {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'admin-1', role: 'ADMIN', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const user: User = {
    id: 'admin-1',
    name: 'System Admin',
    email: 'admin@example.com',
    role: 'ADMIN',
    createdAt: '2030-01-01T00:00:00.000Z',
  };
  localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({ token: `${header}.${body}.sig`, user }),
  );
}

const dummyApi = {
  auth: { register: vi.fn(), login: vi.fn() },
  events: {} as AppApi['events'],
  bookings: {} as AppApi['bookings'],
} as AppApi;

function renderAdminShell(initialPath = '/admin') {
  render(
    <AuthProvider api={dummyApi}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/" element={<div>Public Storefront</div>} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>Overview Content</div>} />
            <Route path="events" element={<div>Events Content</div>} />
            <Route path="users" element={<div>Users Content</div>} />
            <Route path="bookings" element={<div>Bookings Content</div>} />
            <Route path="activity-logs" element={<div>Logs Content</div>} />
            <Route path="settings" element={<div>Settings Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('AdminLayout', () => {
  beforeEach(() => {
    localStorage.clear();
    seedAdmin();
  });

  it('renders all 6 admin sidebar links, breadcrumbs, and admin identity', () => {
    renderAdminShell('/admin/users');

    expect(screen.getByRole('link', { name: /overview/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /events/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /users/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /activity logs/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /settings/i })).toBeInTheDocument();

    expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toHaveTextContent(
      /admin.*users/i,
    );
    expect(screen.getByText('Users Content')).toBeInTheDocument();
    expect(screen.getByText('System Admin')).toBeInTheDocument();
  });

  it('allows navigating across admin sections and returning to the storefront', async () => {
    const user = userEvent.setup();
    renderAdminShell('/admin');

    await user.click(screen.getByRole('link', { name: /bookings/i }));
    expect(screen.getByText('Bookings Content')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /storefront/i }));
    expect(screen.getByText('Public Storefront')).toBeInTheDocument();
  });
});

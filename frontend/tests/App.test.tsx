import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { AuthProvider } from '../src/contexts/AuthContext';
import type { AppApi } from '../src/services/api';
import type { User, UserRole } from '../src/types/api';

function seedSession(role: UserRole) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'u-1', role, exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const user: User = {
    id: 'u-1',
    name: role === 'ADMIN' ? 'System Admin' : 'Asha Patel',
    email: `${role.toLowerCase()}@example.com`,
    role,
    createdAt: '2030-01-01T00:00:00.000Z',
  };
  localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({ token: `${header}.${body}.sig`, user }),
  );
}

function renderApp(initialPath = '/') {
  const api: AppApi = {
    auth: { register: vi.fn(), login: vi.fn() },
    events: {
      list: vi.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 9, total: 0, totalPages: 0 },
      }),
      search: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      addSeats: vi.fn(),
    },
    bookings: {
      book: vi.fn(),
      listMine: vi.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
      cancel: vi.fn(),
    },
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter initialEntries={[initialPath]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('App shell & navigation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders brand link and public auth links for guests', async () => {
    renderApp('/');

    expect(screen.getByRole('link', { name: /event ticket booking/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /register/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });

  it('shows My Bookings and Log out for USER, hiding Admin link', async () => {
    const user = userEvent.setup();
    seedSession('USER');
    renderApp('/');

    expect(await screen.findByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
  });

  it('shows Admin navigation link for ADMIN users', async () => {
    seedSession('ADMIN');
    renderApp('/');

    expect(await screen.findByRole('link', { name: /^admin$/i })).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { LoginPage } from '../../../src/pages/LoginPage';
import { RegisterPage } from '../../../src/pages/RegisterPage';
import type { AppApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';

function validJwt(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'u-1', role: 'USER', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

function setup(overrides: Partial<AppApi['auth']> = {}, initialEntry = '/login') {
  const api: AppApi = {
    auth: {
      register: vi.fn().mockResolvedValue({
        user: {
          id: 'u-1',
          name: 'Asha Patel',
          email: 'asha@example.com',
          role: 'USER',
          createdAt: '2030-01-01T00:00:00.000Z',
        },
      }),
      login: vi.fn().mockResolvedValue({
        token: validJwt(),
        user: {
          id: 'u-1',
          name: 'Asha Patel',
          email: 'asha@example.com',
          role: 'USER',
          createdAt: '2030-01-01T00:00:00.000Z',
        },
      }),
      ...overrides,
    },
    events: {} as AppApi['events'],
    bookings: {} as AppApi['bookings'],
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/" element={<div>Events Dashboard</div>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

  return { api };
}

describe('Auth pages', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('validates registration fields client-side before calling the API', async () => {
    const user = userEvent.setup();
    const { api } = setup({}, '/register');

    await user.type(screen.getByLabelText(/name/i), 'Asha');
    await user.type(screen.getByLabelText(/email/i), 'bad-email');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(api.auth.register).not.toHaveBeenCalled();
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
  });

  it('submits valid registration and navigates to login', async () => {
    const user = userEvent.setup();
    const { api } = setup({}, '/register');

    await user.type(screen.getByLabelText(/name/i), 'Asha Patel');
    await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(api.auth.register).toHaveBeenCalledWith({
      name: 'Asha Patel',
      email: 'asha@example.com',
      password: 'secret123',
    });
    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('displays server errors on failed registration (e.g. duplicate email)', async () => {
    const user = userEvent.setup();
    setup(
      {
        register: vi
          .fn()
          .mockRejectedValue(
            new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists'),
          ),
      },
      '/register',
    );

    await user.type(screen.getByLabelText(/name/i), 'Asha Patel');
    await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByText(/an account with this email already exists/i),
    ).toBeInTheDocument();
  });

  it('logs in successfully and redirects to the events dashboard', async () => {
    const user = userEvent.setup();
    const { api } = setup({}, '/login');

    await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(api.auth.login).toHaveBeenCalledWith({
      email: 'asha@example.com',
      password: 'secret123',
    });
    expect(await screen.findByText('Events Dashboard')).toBeInTheDocument();
  });

  it('shows API error on invalid login credentials', async () => {
    const user = userEvent.setup();
    setup(
      {
        login: vi
          .fn()
          .mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')),
      },
      '/login',
    );

    await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrongpass1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();
  });
});

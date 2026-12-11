import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../src/contexts/AuthContext';
import type { AppApi } from '../../src/services/api';
import type { User } from '../../src/types/api';

function makeToken(expSecondsFromNow: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expSecondsFromNow;
  const body = btoa(JSON.stringify({ sub: 'u-1', role: 'USER', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

const sampleUser: User = {
  id: 'u-1',
  name: 'Asha Patel',
  email: 'asha@example.com',
  role: 'USER',
  createdAt: '2030-01-01T00:00:00.000Z',
};

function createMockApi(overrides: Partial<AppApi['auth']> = {}): AppApi {
  return {
    auth: {
      register: vi.fn(),
      login: vi.fn().mockResolvedValue({ token: makeToken(3600), user: sampleUser }),
      ...overrides,
    },
    events: {} as AppApi['events'],
    bookings: {} as AppApi['bookings'],
  };
}

function AuthConsumer() {
  const { user, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="auth-state">{isAuthenticated ? `logged-in:${user?.email}` : 'anon'}</span>
      <button onClick={() => void login({ email: 'asha@example.com', password: 'secret123' })}>
        Do Login
      </button>
      <button onClick={logout}>Do Logout</button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('restores a valid persisted session from localStorage', () => {
    localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({ token: makeToken(3600), user: sampleUser }),
    );

    render(
      <AuthProvider api={createMockApi()}>
        <AuthConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-in:asha@example.com');
  });

  it('discards an expired persisted token on initialization', () => {
    localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({ token: makeToken(-60), user: sampleUser }),
    );

    render(
      <AuthProvider api={createMockApi()}>
        <AuthConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-state')).toHaveTextContent('anon');
    expect(localStorage.getItem('etb_auth_session')).toBeNull();
  });

  it('persists session on login and clears it on logout', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider api={createMockApi()}>
        <AuthConsumer />
      </AuthProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Do Login' }));
    expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-in:asha@example.com');
    expect(localStorage.getItem('etb_auth_session')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Do Logout' }));
    expect(screen.getByTestId('auth-state')).toHaveTextContent('anon');
    expect(localStorage.getItem('etb_auth_session')).toBeNull();
  });

  it('automatically logs out when a token reaches expiration', () => {
    vi.useFakeTimers();
    localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({ token: makeToken(5), user: sampleUser }),
    );

    render(
      <AuthProvider api={createMockApi()}>
        <AuthConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-in:asha@example.com');

    act(() => {
      vi.advanceTimersByTime(5500);
    });

    expect(screen.getByTestId('auth-state')).toHaveTextContent('anon');
    vi.useRealTimers();
  });
});

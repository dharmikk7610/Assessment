import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { MyBookingsPage } from '../../../src/pages/MyBookingsPage';
import type { AppApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { BookingItem, User } from '../../../src/types/api';

function seedUserSession() {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'u-1', role: 'USER', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const user: User = {
    id: 'u-1',
    name: 'Asha',
    email: 'asha@example.com',
    role: 'USER',
    createdAt: '2030-01-01T00:00:00.000Z',
  };
  localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({ token: `${header}.${body}.sig`, user }),
  );
}

const confirmedFuture: BookingItem = {
  id: 'bkg-1',
  userId: 'u-1',
  eventId: 'evt-1',
  tickets: 2,
  unitPrice: '499.99',
  totalPrice: '999.98',
  bookingDateTime: '2030-01-05T10:00:00.000Z',
  status: 'CONFIRMED',
  createdAt: '2030-01-05T10:00:00.000Z',
  updatedAt: '2030-01-05T10:00:00.000Z',
  event: {
    id: 'evt-1',
    eventCode: 'ROCK-01',
    name: 'Rock Night',
    venue: 'City Arena',
    eventDateTime: '2030-06-01T18:00:00.000Z',
  },
};

const alreadyCancelled: BookingItem = {
  ...confirmedFuture,
  id: 'bkg-2',
  tickets: 1,
  unitPrice: '150.00',
  totalPrice: '150.00',
  status: 'CANCELLED',
  event: {
    ...confirmedFuture.event,
    id: 'evt-2',
    name: 'Jazz Evening',
  },
};

const startedEventBooking: BookingItem = {
  ...confirmedFuture,
  id: 'bkg-3',
  tickets: 1,
  unitPrice: '300.00',
  totalPrice: '300.00',
  event: {
    ...confirmedFuture.event,
    id: 'evt-3',
    name: 'Old Show',
    eventDateTime: '2020-01-01T18:00:00.000Z',
  },
};

function renderMyBookings(overrides: Partial<AppApi['bookings']> = {}) {
  const listMine =
    overrides.listMine ??
    vi.fn().mockResolvedValue({
      data: [confirmedFuture, alreadyCancelled, startedEventBooking],
      pagination: { page: 1, limit: 10, total: 3, totalPages: 1 },
    });
  const cancel =
    overrides.cancel ??
    vi.fn().mockResolvedValue({ booking: { ...confirmedFuture, status: 'CANCELLED' } });

  const api: AppApi = {
    auth: { register: vi.fn(), login: vi.fn() },
    events: {} as AppApi['events'],
    bookings: {
      book: vi.fn(),
      listMine,
      cancel,
      ...overrides,
    },
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <MyBookingsPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { listMine, cancel };
}

describe('MyBookingsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedUserSession();
  });

  it('renders booking details, statuses, and only enables cancel for confirmed future events', async () => {
    renderMyBookings();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText('$999.98')).toBeInTheDocument();
    expect(screen.getByText('Jazz Evening')).toBeInTheDocument();
    expect(screen.getByText('Old Show')).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);
  });

  it('requires confirmation before cancelling and refreshes bookings after cancellation', async () => {
    const user = userEvent.setup();
    const listMine = vi
      .fn()
      .mockResolvedValueOnce({
        data: [confirmedFuture],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [{ ...confirmedFuture, status: 'CANCELLED' }],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    const cancel = vi
      .fn()
      .mockResolvedValue({ booking: { ...confirmedFuture, status: 'CANCELLED' } });

    renderMyBookings({ listMine, cancel });

    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));

    expect(cancel).not.toHaveBeenCalled();
    expect(screen.getByText(/are you sure you want to cancel/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() => {
      expect(cancel).toHaveBeenCalledWith('bkg-1');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/booking cancelled/i);
    expect(listMine).toHaveBeenCalledTimes(2);
  });

  it('shows empty state when user has no bookings', async () => {
    renderMyBookings({
      listMine: vi.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    });

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });

  it('shows API error when cancellation fails', async () => {
    const user = userEvent.setup();
    renderMyBookings({
      listMine: vi.fn().mockResolvedValue({
        data: [confirmedFuture],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      }),
      cancel: vi
        .fn()
        .mockRejectedValue(new ApiError(409, 'EVENT_STARTED', 'This event has already started')),
    });

    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already started/i);
  });
});

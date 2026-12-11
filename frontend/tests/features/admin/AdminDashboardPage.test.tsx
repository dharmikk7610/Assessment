import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminDashboardPage } from '../../../src/pages/AdminDashboardPage';
import type { AppApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { EventItem, User } from '../../../src/types/api';

function seedAdminSession() {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'admin-1', role: 'ADMIN', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const user: User = {
    id: 'admin-1',
    name: 'Admin',
    email: 'admin@example.com',
    role: 'ADMIN',
    createdAt: '2030-01-01T00:00:00.000Z',
  };
  localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({ token: `${header}.${body}.sig`, user }),
  );
}

const existingEvent: EventItem = {
  id: 'evt-1',
  eventCode: 'ROCK-01',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  description: 'Live rock concert.',
  eventDateTime: '2030-06-01T18:00:00.000Z',
  ticketPrice: '499.99',
  totalSeats: 100,
  availableSeats: 60,
  createdAt: '2030-01-01T00:00:00.000Z',
  updatedAt: '2030-01-01T00:00:00.000Z',
};

const pastEvent: EventItem = {
  ...existingEvent,
  id: 'evt-past',
  eventCode: 'PAST-01',
  name: 'Past Concert',
  eventDateTime: '2020-01-01T18:00:00.000Z',
};

function renderAdmin(overrides: Partial<AppApi['events']> = {}) {
  const eventsApi: AppApi['events'] = {
    list: vi.fn().mockResolvedValue({
      data: [existingEvent],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
    search: vi.fn(),
    getById: vi.fn(),
    create: vi.fn().mockResolvedValue({
      event: { ...existingEvent, id: 'evt-2', eventCode: 'JAZZ-01', name: 'Jazz Night' },
    }),
    update: vi.fn().mockResolvedValue({ event: { ...existingEvent, name: 'Rock Night Deluxe' } }),
    remove: vi.fn().mockResolvedValue(undefined),
    addSeats: vi
      .fn()
      .mockResolvedValue({ event: { ...existingEvent, totalSeats: 120, availableSeats: 80 } }),
    ...overrides,
  };

  const api: AppApi = {
    auth: { register: vi.fn(), login: vi.fn() },
    events: eventsApi,
    bookings: {} as AppApi['bookings'],
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { eventsApi };
}

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedAdminSession();
  });

  it('creates a new event and displays validation errors on invalid fields', async () => {
    const user = userEvent.setup();
    const { eventsApi } = renderAdmin();
    await screen.findByText('Rock Night');

    await user.click(screen.getByRole('button', { name: /create event/i }));
    expect(eventsApi.create).not.toHaveBeenCalled();
    expect(screen.getByText(/event code must be 3-30/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event code/i), 'JAZZ-01');
    await user.type(screen.getByLabelText(/^event name/i), 'Jazz Night');
    await user.type(screen.getByLabelText(/venue/i), 'Blue Note');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    await user.type(screen.getByLabelText(/description/i), 'Smooth jazz evening.');
    await user.type(screen.getByLabelText(/date & time/i), '2030-08-15T19:30');
    await user.type(screen.getByLabelText(/ticket price/i), '150');
    await user.type(screen.getByLabelText(/total seats/i), '80');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'JAZZ-01',
          name: 'Jazz Night',
          venue: 'Blue Note',
          category: 'Music',
          ticketPrice: 150,
          totalSeats: 80,
        }),
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/event created/i);
  });

  it('edits an existing event without sending totalSeats', async () => {
    const user = userEvent.setup();
    const { eventsApi } = renderAdmin();
    await screen.findByText('Rock Night');

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const nameInput = screen.getByLabelText(/^event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Rock Night Deluxe');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(eventsApi.update).toHaveBeenCalledWith(
        'evt-1',
        expect.not.objectContaining({ totalSeats: expect.anything() }),
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/event updated/i);
  });

  it('adds seats to an event and validates positive whole numbers', async () => {
    const user = userEvent.setup();
    const { eventsApi } = renderAdmin();
    await screen.findByText('Rock Night');

    const seatsInput = screen.getByLabelText(/add seats for rock night/i);
    await user.type(seatsInput, '20');
    await user.click(screen.getByRole('button', { name: /\+ add seats/i }));

    await waitFor(() => {
      expect(eventsApi.addSeats).toHaveBeenCalledWith('evt-1', 20);
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/added 20 seat/i);
  });

  it('confirms deletion before deleting and displays API error if event has bookings', async () => {
    const user = userEvent.setup();
    const { eventsApi } = renderAdmin({
      remove: vi
        .fn()
        .mockRejectedValue(
          new ApiError(409, 'EVENT_HAS_BOOKINGS', 'Cannot delete an event that has bookings'),
        ),
    });
    await screen.findByText('Rock Night');

    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(eventsApi.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(eventsApi.remove).toHaveBeenCalledWith('evt-1');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /cannot delete an event that has bookings/i,
    );
  });

  it('shows loading, empty, and error states for managed events', async () => {
    renderAdmin({
      list: vi.fn().mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
    });

    expect(screen.getByRole('status')).toHaveTextContent(/loading managed events/i);
    expect(await screen.findByText(/no events created yet/i)).toBeInTheDocument();

    renderAdmin({
      list: vi.fn().mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'Admin access required')),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/admin access required/i);
  });

  it('marks started events as Past event and disables editing or adding seats to them', async () => {
    renderAdmin({
      list: vi.fn().mockResolvedValue({
        data: [pastEvent],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      }),
    });

    await screen.findByText('Past Concert');
    expect(screen.getByText(/past event/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /\+ add seats/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^delete$/i })).toBeEnabled();
  });

  it('rejects invalid seat additions client-side and surfaces seat-limit API errors', async () => {
    const user = userEvent.setup();
    const { eventsApi } = renderAdmin({
      addSeats: vi
        .fn()
        .mockRejectedValue(
          new ApiError(409, 'SEAT_LIMIT_EXCEEDED', 'An event cannot have more than 1000000 seats'),
        ),
    });
    await screen.findByText('Rock Night');

    const seatsInput = screen.getByLabelText(/add seats for rock night/i);
    await user.type(seatsInput, '0');
    await user.click(screen.getByRole('button', { name: /\+ add seats/i }));
    expect(eventsApi.addSeats).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number between 1 and 1,000,000/i);

    await user.clear(seatsInput);
    await user.type(seatsInput, '10');
    await user.click(screen.getByRole('button', { name: /\+ add seats/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot have more than 1000000/i);
  });

  it('disables add-seats and delete buttons while requests are in flight to prevent double submission', async () => {
    const user = userEvent.setup();
    let resolveAdd!: (val: { event: EventItem }) => void;
    let resolveDel!: () => void;
    const addPromise = new Promise<{ event: EventItem }>((r) => {
      resolveAdd = r;
    });
    const delPromise = new Promise<void>((r) => {
      resolveDel = r;
    });

    renderAdmin({
      addSeats: vi.fn().mockReturnValue(addPromise),
      remove: vi.fn().mockReturnValue(delPromise),
    });
    await screen.findByText('Rock Night');

    await user.type(screen.getByLabelText(/add seats for rock night/i), '5');
    await user.click(screen.getByRole('button', { name: /\+ add seats/i }));
    expect(screen.getByRole('button', { name: /adding/i })).toBeDisabled();
    resolveAdd({ event: { ...existingEvent, totalSeats: 105, availableSeats: 65 } });
    expect(await screen.findByRole('status')).toHaveTextContent(/added 5 seat/i);

    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(screen.getByRole('button', { name: /deleting/i })).toBeDisabled();
    resolveDel();
    expect(await screen.findByRole('status')).toHaveTextContent(/event deleted/i);
  });

  it('supports cancelling edit, cancelling delete, pagination, and surfaces duplicate-code errors', async () => {
    const user = userEvent.setup();
    const listMock = vi.fn().mockResolvedValue({
      data: [existingEvent],
      pagination: { page: 1, limit: 20, total: 25, totalPages: 2 },
    });
    const { eventsApi } = renderAdmin({
      list: listMock,
      update: vi
        .fn()
        .mockRejectedValue(
          new ApiError(409, 'DUPLICATE_EVENT_CODE', 'Event code ROCK-01 is already in use'),
        ),
    });
    await screen.findByText('Rock Night');

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    expect(screen.getByRole('heading', { name: /edit event/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already in use/i);

    await user.click(screen.getByRole('button', { name: /cancel edit/i }));
    expect(screen.getByRole('heading', { name: /create new event/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(eventsApi.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => {
      expect(listMock).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    });
  });
});

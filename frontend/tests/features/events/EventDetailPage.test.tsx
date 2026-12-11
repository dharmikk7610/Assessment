import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { EventDetailPage } from '../../../src/pages/EventDetailPage';
import type { AppApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { BookingItem, EventItem, User } from '../../../src/types/api';

function makeToken(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = btoa(JSON.stringify({ sub: 'u-1', role: 'USER', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

const sampleEvent: EventItem = {
  id: 'evt-1',
  eventCode: 'ROCK-01',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  description: 'A great live rock concert.',
  eventDateTime: '2030-06-01T18:00:00.000Z',
  ticketPrice: '499.99',
  totalSeats: 100,
  availableSeats: 5,
  createdAt: '2030-01-01T00:00:00.000Z',
  updatedAt: '2030-01-01T00:00:00.000Z',
};

const sampleBooking: BookingItem = {
  id: 'bkg-1',
  userId: 'u-1',
  eventId: 'evt-1',
  tickets: 3,
  unitPrice: '499.99',
  totalPrice: '1499.97',
  bookingDateTime: '2030-01-02T10:00:00.000Z',
  status: 'CONFIRMED',
  createdAt: '2030-01-02T10:00:00.000Z',
  updatedAt: '2030-01-02T10:00:00.000Z',
  event: {
    id: 'evt-1',
    eventCode: 'ROCK-01',
    name: 'Rock Night',
    venue: 'City Arena',
    eventDateTime: '2030-06-01T18:00:00.000Z',
  },
};

function setup(
  options: {
    loggedIn?: boolean;
    event?: EventItem;
    getByIdImpl?: AppApi['events']['getById'];
    bookImpl?: AppApi['bookings']['book'];
  } = {},
) {
  if (options.loggedIn) {
    const user: User = {
      id: 'u-1',
      name: 'Asha',
      email: 'asha@example.com',
      role: 'USER',
      createdAt: '2030-01-01T00:00:00.000Z',
    };
    localStorage.setItem('etb_auth_session', JSON.stringify({ token: makeToken(), user }));
  }

  const getById =
    options.getByIdImpl ?? vi.fn().mockResolvedValue({ event: options.event ?? sampleEvent });
  const book = options.bookImpl ?? vi.fn().mockResolvedValue({ booking: sampleBooking });

  const api: AppApi = {
    auth: { register: vi.fn(), login: vi.fn() },
    events: {
      list: vi.fn(),
      search: vi.fn(),
      getById,
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      addSeats: vi.fn(),
    },
    bookings: {
      book,
      listMine: vi.fn(),
      cancel: vi.fn(),
    },
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter initialEntries={['/events/evt-1']}>
        <Routes>
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route path="/bookings" element={<div>My Bookings Screen</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

  return { api, book, getById };
}

describe('EventDetailPage & booking flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders full event information and prompts anonymous visitors to sign in to book', async () => {
    setup({ loggedIn: false });

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByText('A great live rock concert.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in to book/i })).toBeInTheDocument();
  });

  it('updates calculated total preview accurately and prevents booking above available seats', async () => {
    const user = userEvent.setup();
    const { book } = setup({ loggedIn: true });

    await screen.findByRole('heading', { name: 'Rock Night' });
    const qtyInput = screen.getByLabelText(/number of tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '3');

    expect(screen.getByTestId('booking-total')).toHaveTextContent('$1499.97');

    await user.clear(qtyInput);
    await user.type(qtyInput, '6');
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(book).not.toHaveBeenCalled();
    expect(screen.getByText(/only 5 seat\(s\) are currently available/i)).toBeInTheDocument();
  });

  it('books tickets, shows confirmation, and refreshes event seat count', async () => {
    const user = userEvent.setup();
    const getByIdImpl = vi
      .fn()
      .mockResolvedValueOnce({ event: sampleEvent })
      .mockResolvedValueOnce({ event: { ...sampleEvent, availableSeats: 2 } });
    const { book } = setup({ loggedIn: true, getByIdImpl });

    await screen.findByRole('heading', { name: 'Rock Night' });
    const qtyInput = screen.getByLabelText(/number of tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '3');
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(book).toHaveBeenCalledWith('evt-1', 3);
    expect(await screen.findByRole('status')).toHaveTextContent(/booking confirmed/i);
    expect(await screen.findByText(/2 \/ 100 seats available/i)).toBeInTheDocument();
  });

  it('displays conflict errors (e.g. concurrent sell-out) and refreshes event availability', async () => {
    const user = userEvent.setup();
    const getByIdImpl = vi
      .fn()
      .mockResolvedValueOnce({ event: sampleEvent })
      .mockResolvedValueOnce({ event: { ...sampleEvent, availableSeats: 1 } });
    setup({
      loggedIn: true,
      getByIdImpl,
      bookImpl: vi
        .fn()
        .mockRejectedValue(new ApiError(409, 'INSUFFICIENT_SEATS', 'Only 1 seat(s) available')),
    });

    await screen.findByRole('heading', { name: 'Rock Night' });
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/only 1 seat\(s\) available/i);
    expect(await screen.findByText(/1 \/ 100 seats available/i)).toBeInTheDocument();
  });

  it('disables booking for sold-out events', async () => {
    setup({ loggedIn: true, event: { ...sampleEvent, availableSeats: 0 } });

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(screen.getByText(/sold out/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm booking/i })).not.toBeInTheDocument();
  });

  it('closes booking for past events', async () => {
    setup({
      loggedIn: true,
      event: { ...sampleEvent, eventDateTime: '2020-01-01T18:00:00.000Z' },
    });

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(screen.getByText(/this event has already started/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm booking/i })).not.toBeInTheDocument();
  });
});

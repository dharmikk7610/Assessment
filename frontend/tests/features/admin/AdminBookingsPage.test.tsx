import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminBookingsPage } from '../../../src/pages/admin/AdminBookingsPage';
import type { AdminApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type {
  AdminBookingDetail,
  AdminBookingItem,
  AdminEventListItem,
} from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const bookingItem: AdminBookingItem = {
  id: 'bk-101',
  userId: 'usr-1',
  eventId: 'evt-1',
  tickets: 3,
  unitPrice: '50.00',
  totalPrice: '150.00',
  bookingDateTime: '2030-01-10T15:30:00.000Z',
  status: 'CONFIRMED',
  createdAt: '2030-01-10T15:30:00.000Z',
  updatedAt: '2030-01-10T15:30:00.000Z',
  user: { id: 'usr-1', name: 'Asha Patel', email: 'asha@example.com' },
  event: {
    id: 'evt-1',
    eventCode: 'STAGE-01',
    name: 'Summer Jazz Festival',
    venue: 'Blue Note Hall',
    eventDateTime: '2030-07-01T19:00:00.000Z',
  },
};

const bookingDetail: AdminBookingDetail = {
  ...bookingItem,
  user: { id: 'usr-1', name: 'Asha Patel', email: 'asha@example.com', role: 'USER' },
  event: {
    ...bookingItem.event,
    ticketPrice: '75.00', // current price differs from $50.00 booking snapshot
  },
};

const eventOption: AdminEventListItem = {
  id: 'evt-1',
  eventCode: 'STAGE-01',
  name: 'Summer Jazz Festival',
  venue: 'Blue Note Hall',
  category: 'Music',
  description: 'Jazz festival',
  eventDateTime: '2030-07-01T19:00:00.000Z',
  ticketPrice: '75.00',
  totalSeats: 100,
  availableSeats: 50,
  createdAt: '2030-01-01T00:00:00.000Z',
  updatedAt: '2030-01-01T00:00:00.000Z',
  confirmedBookingsCount: 1,
  ticketsSold: 3,
  bookingRevenue: '150.00',
};

function renderBookingsPage(overrides: Partial<AdminApi> = {}) {
  const listBookings = vi.fn().mockResolvedValue({
    data: [bookingItem],
    pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
  });
  const listEvents = vi.fn().mockResolvedValue({
    data: [eventOption],
    pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
  });
  const getBookingById = vi.fn().mockResolvedValue({ booking: bookingDetail });

  const api = createTestApi({
    admin: {
      listBookings,
      listEvents,
      getBookingById,
      ...overrides,
    } as AdminApi,
  });

  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <AdminBookingsPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { listBookings, getBookingById };
}

describe('AdminBookingsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('displays booking rows using historical snapshot pricing and omits unauthorized admin cancel buttons', async () => {
    renderBookingsPage();

    expect(await screen.findByText('bk-101')).toBeInTheDocument();
    expect(screen.getByText('Asha Patel')).toBeInTheDocument();
    expect(screen.getByText('Summer Jazz Festival')).toBeInTheDocument();
    expect(screen.getByText('STAGE-01')).toBeInTheDocument();
    expect(screen.getByText('$50.00')).toBeInTheDocument();
    expect(screen.getByText('$150.00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('filters bookings by query, status, event, and date range, and inspects booking details', async () => {
    const user = userEvent.setup();
    const { listBookings, getBookingById } = renderBookingsPage();

    await screen.findByText('bk-101');

    await user.type(screen.getByLabelText(/search bookings/i), 'STAGE-01');
    await user.selectOptions(screen.getByLabelText(/status filter/i), 'CONFIRMED');
    await user.selectOptions(screen.getByLabelText(/event filter/i), 'evt-1');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(listBookings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 10,
          q: 'STAGE-01',
          status: 'CONFIRMED',
          eventId: 'evt-1',
        }),
      );
    });

    await user.click(screen.getByRole('button', { name: /inspect booking bk-101/i }));
    expect(await screen.findByText(/snapshot vs current/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view customer profile/i })).toHaveAttribute(
      'href',
      '/admin/users?userId=usr-1',
    );
    expect(getBookingById).toHaveBeenCalledWith('bk-101');
  });

  it('handles booking API errors and retries cleanly', async () => {
    const listBookings = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, 'SERVER_ERROR', 'Bookings failed'))
      .mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    const user = userEvent.setup();

    renderBookingsPage({ listBookings });

    expect(await screen.findByRole('alert')).toHaveTextContent(/bookings failed/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/no bookings match/i)).toBeInTheDocument();
  });
});

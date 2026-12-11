import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminUsersPage } from '../../../src/pages/admin/AdminUsersPage';
import type { AdminApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { AdminUserDetail, AdminUserSummary, BookingItem } from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const users: AdminUserSummary[] = [
  {
    id: 'usr-1001-aaaa',
    name: 'Asha Patel',
    email: 'asha@example.com',
    role: 'USER',
    createdAt: '2030-01-05T10:00:00.000Z',
    updatedAt: '2030-01-05T10:00:00.000Z',
    bookingsCount: 2,
  },
  {
    id: 'usr-2002-bbbb',
    name: 'Vikram Rao',
    email: 'vikram@example.com',
    role: 'ADMIN',
    createdAt: '2030-01-02T09:00:00.000Z',
    updatedAt: '2030-01-02T09:00:00.000Z',
    bookingsCount: 0,
  },
];

const userDetail: AdminUserDetail = {
  ...users[0],
  confirmedBookingsCount: 2,
  totalSpent: '190.00',
};

const userBookings: BookingItem[] = [
  {
    id: 'bk-99',
    userId: 'usr-1001-aaaa',
    eventId: 'evt-1',
    tickets: 2,
    unitPrice: '95.00',
    totalPrice: '190.00',
    bookingDateTime: '2030-01-06T14:00:00.000Z',
    status: 'CONFIRMED',
    createdAt: '2030-01-06T14:00:00.000Z',
    updatedAt: '2030-01-06T14:00:00.000Z',
    event: {
      id: 'evt-1',
      eventCode: 'JAZZ-01',
      name: 'Jazz Gala',
      venue: 'Symphony Hall',
      eventDateTime: '2030-06-15T19:00:00.000Z',
    },
  },
];

function renderUsersPage(overrides: Partial<AdminApi> = {}, initialPath = '/admin/users') {
  const listUsers = vi.fn().mockResolvedValue({
    data: users,
    pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
  });
  const getUserById = vi.fn().mockResolvedValue({ user: userDetail });
  const getUserBookings = vi.fn().mockResolvedValue({
    data: userBookings,
    pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
  });

  const api = createTestApi({
    admin: {
      listUsers,
      getUserById,
      getUserBookings,
      ...overrides,
    } as AdminApi,
  });

  render(
    <AuthProvider api={api}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AdminUsersPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { listUsers, getUserById, getUserBookings };
}

describe('AdminUsersPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('lists users with ID, name, email, role, registration date, and bookings count without password fields', async () => {
    renderUsersPage();

    expect(await screen.findByText('Asha Patel')).toBeInTheDocument();
    expect(screen.getByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('usr-1001-aaaa')).toBeInTheDocument();
    expect(screen.getByText('Vikram Rao')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByText(/password/i)).not.toBeInTheDocument();
  });

  it('searches users by name or email, filters by role, and opens user detail + booking history drawer', async () => {
    const user = userEvent.setup();
    const { listUsers, getUserById, getUserBookings } = renderUsersPage();

    await screen.findByText('Asha Patel');

    await user.type(screen.getByLabelText(/search users/i), 'asha');
    await user.selectOptions(screen.getByLabelText(/role filter/i), 'USER');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(listUsers).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        q: 'asha',
        role: 'USER',
      });
    });

    await user.click(screen.getByRole('button', { name: /view asha patel/i }));

    expect((await screen.findAllByText('$190.00')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Jazz Gala')).toBeInTheDocument();
    expect(getUserById).toHaveBeenCalledWith('usr-1001-aaaa');
    expect(getUserBookings).toHaveBeenCalledWith('usr-1001-aaaa', { page: 1, limit: 10 });
  });

  it('handles API failure and allows retry', async () => {
    const listUsers = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, 'SERVER_ERROR', 'Users unavailable'))
      .mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    const user = userEvent.setup();

    renderUsersPage({ listUsers });

    expect(await screen.findByRole('alert')).toHaveTextContent(/users unavailable/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/no users match/i)).toBeInTheDocument();
  });
});

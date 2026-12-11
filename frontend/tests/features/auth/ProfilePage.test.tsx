import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { ProfilePage } from '../../../src/pages/ProfilePage';
import type { BookingItem } from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const sampleBookings: BookingItem[] = [
  {
    id: 'bk-1',
    userId: 'user-1',
    eventId: 'evt-1',
    tickets: 2,
    unitPrice: '50.00',
    totalPrice: '100.00',
    bookingDateTime: '2030-01-10T12:00:00.000Z',
    status: 'CONFIRMED',
    createdAt: '2030-01-10T12:00:00.000Z',
    updatedAt: '2030-01-10T12:00:00.000Z',
    event: {
      id: 'evt-1',
      eventCode: 'STAGE-01',
      name: 'Jazz Night',
      venue: 'Symphony Hall',
      eventDateTime: '2030-06-15T20:00:00.000Z',
    },
  },
];

describe('ProfilePage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('displays account profile details and personal booking summary without exposing credentials', async () => {
    seedTestSession('USER', { name: 'Asha Patel', email: 'asha@example.com' });
    const listMine = vi.fn().mockResolvedValue({
      data: sampleBookings,
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    const api = createTestApi({
      bookings: {
        book: vi.fn(),
        listMine,
        cancel: vi.fn(),
      },
    });

    render(
      <AuthProvider api={api}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Asha Patel')).toBeInTheDocument();
    expect(screen.getByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('$100.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /my bookings/i })).toHaveAttribute('href', '/bookings');
    expect(screen.queryByText(/password/i)).not.toBeInTheDocument();
  });

  it('shows Admin workspace shortcut for ADMIN accounts', async () => {
    seedTestSession('ADMIN');
    const api = createTestApi();

    render(
      <AuthProvider api={api}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('System Admin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open admin panel/i })).toHaveAttribute(
      'href',
      '/admin',
    );
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminOverviewPage } from '../../../src/pages/admin/AdminOverviewPage';
import type { AdminApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { AdminDashboardStats } from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const sampleStats: AdminDashboardStats = {
  summary: {
    totalUsers: 42,
    totalEvents: 12,
    upcomingEvents: 9,
    pastEvents: 3,
    totalBookings: 84,
    confirmedBookings: 78,
    cancelledBookings: 6,
    totalTicketsSold: 195,
    availableSeats: 640,
    bookingRevenue: '4250.00',
  },
  charts: {
    bookingStatusDistribution: { confirmed: 78, cancelled: 6 },
    eventPopularity: [
      {
        eventId: 'evt-1',
        eventCode: 'STAGE-01',
        name: 'Summer Jazz Festival',
        venue: 'Blue Note Hall',
        totalSeats: 200,
        availableSeats: 45,
        ticketsSold: 155,
        revenue: '3100.00',
      },
    ],
    bookingsOverTime: [
      {
        date: '2030-01-10',
        confirmedBookings: 5,
        cancelledBookings: 1,
        tickets: 12,
        revenue: '600.00',
      },
      {
        date: '2030-01-11',
        confirmedBookings: 8,
        cancelledBookings: 0,
        tickets: 19,
        revenue: '950.00',
      },
    ],
  },
  recent: {
    users: [
      {
        id: 'u-1',
        name: 'Asha Patel',
        email: 'asha@example.com',
        role: 'USER',
        createdAt: '2030-01-11T10:00:00.000Z',
      },
    ],
    bookings: [
      {
        id: 'bk-1',
        userId: 'u-1',
        eventId: 'evt-1',
        tickets: 3,
        unitPrice: '50.00',
        totalPrice: '150.00',
        bookingDateTime: '2030-01-11T11:00:00.000Z',
        status: 'CONFIRMED',
        createdAt: '2030-01-11T11:00:00.000Z',
        updatedAt: '2030-01-11T11:00:00.000Z',
        user: { id: 'u-1', name: 'Asha Patel', email: 'asha@example.com' },
        event: {
          id: 'evt-1',
          eventCode: 'STAGE-01',
          name: 'Summer Jazz Festival',
          venue: 'Blue Note Hall',
          eventDateTime: '2030-07-01T19:00:00.000Z',
        },
      },
    ],
    activity: [
      {
        id: 'log-1',
        actorId: 'u-1',
        actorEmail: 'asha@example.com',
        action: 'BOOKING_CREATED',
        entityType: 'BOOKING',
        entityId: 'bk-1',
        metadata: { tickets: 3 },
        ipAddress: '127.0.0.1',
        createdAt: '2030-01-11T11:00:00.000Z',
        actor: { id: 'u-1', name: 'Asha Patel', email: 'asha@example.com' },
      },
    ],
  },
};

function renderOverview(adminOverrides: Partial<AdminApi> = {}) {
  const api = createTestApi({
    admin: {
      getDashboardStats: vi.fn().mockResolvedValue(sampleStats),
      ...adminOverrides,
    } as AdminApi,
  });
  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <AdminOverviewPage />
      </MemoryRouter>
    </AuthProvider>,
  );
  return { api };
}

describe('AdminOverviewPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('renders real PostgreSQL KPI statistics, charts, and recent activity feeds', async () => {
    renderOverview();

    expect(screen.getByTestId('overview-loading')).toBeInTheDocument();

    expect(await screen.findByText('$4,250.00')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('195')).toBeInTheDocument();
    expect(screen.getByText('640')).toBeInTheDocument();
    expect(screen.getByText(/9 upcoming/i)).toBeInTheDocument();
    expect(screen.getByText(/78 confirmed/i)).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /bookings over time/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /booking status distribution/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /event popularity/i })).toBeInTheDocument();

    expect(screen.getAllByText('Summer Jazz Festival').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Asha Patel').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('BOOKING_CREATED')).toBeInTheDocument();
  });

  it('handles API failure cleanly and allows retry', async () => {
    const getDashboardStats = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'Database timeout'))
      .mockResolvedValueOnce(sampleStats);
    const user = userEvent.setup();

    renderOverview({ getDashboardStats });

    expect(await screen.findByRole('alert')).toHaveTextContent(/database timeout/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('$4,250.00')).toBeInTheDocument();
    });
    expect(getDashboardStats).toHaveBeenCalledTimes(2);
  });

  it('shows clean empty states when no platform data exists yet', async () => {
    renderOverview({
      getDashboardStats: vi.fn().mockResolvedValue({
        summary: {
          totalUsers: 1,
          totalEvents: 0,
          upcomingEvents: 0,
          pastEvents: 0,
          totalBookings: 0,
          confirmedBookings: 0,
          cancelledBookings: 0,
          totalTicketsSold: 0,
          availableSeats: 0,
          bookingRevenue: '0.00',
        },
        charts: {
          bookingStatusDistribution: { confirmed: 0, cancelled: 0 },
          eventPopularity: [],
          bookingsOverTime: [],
        },
        recent: { users: [], bookings: [], activity: [] },
      }),
    });

    expect(await screen.findByText('$0.00')).toBeInTheDocument();
    expect(screen.getByText(/no booking history recorded/i)).toBeInTheDocument();
    expect(screen.getByText(/no confirmed ticket sales yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no audit events recorded yet/i)).toBeInTheDocument();
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { EventsPage } from '../../../src/pages/EventsPage';
import type { AppApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { EventItem } from '../../../src/types/api';

const sampleEvents: EventItem[] = [
  {
    id: 'evt-1',
    eventCode: 'ROCK-01',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'Music',
    description: 'Live rock concert.',
    eventDateTime: '2030-06-01T18:00:00.000Z',
    ticketPrice: '499.99',
    totalSeats: 100,
    availableSeats: 25,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
  },
  {
    id: 'evt-2',
    eventCode: 'TECH-01',
    name: 'Tech Summit',
    venue: 'Convention Center',
    category: 'Conference',
    description: 'Annual software conference.',
    eventDateTime: '2030-07-10T09:00:00.000Z',
    ticketPrice: '0.00',
    totalSeats: 50,
    availableSeats: 0,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
  },
];

function renderEventsPage(overrides: Partial<AppApi['events']> = {}) {
  const api: AppApi = {
    auth: { register: vi.fn(), login: vi.fn() },
    events: {
      list: vi.fn().mockResolvedValue({
        data: sampleEvents,
        pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
      }),
      search: vi.fn().mockResolvedValue({
        data: [sampleEvents[0]!],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      }),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      addSeats: vi.fn(),
      ...overrides,
    },
    bookings: {} as AppApi['bookings'],
  };

  render(
    <AuthProvider api={api}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<EventsPage />} />
          <Route path="/events/:id" element={<div>Event Detail View</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

  return { api };
}

describe('EventsPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows a loading indicator then renders event cards with details and sold-out status', async () => {
    renderEventsPage();

    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i);

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText('City Arena')).toBeInTheDocument();
    expect(screen.getByText('$499.99')).toBeInTheDocument();
    expect(screen.getByText(/25 \/ 100 seats/i)).toBeInTheDocument();
    expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText(/sold out/i)).toBeInTheDocument();
  });

  it('shows an empty state when no events match', async () => {
    renderEventsPage({
      list: vi.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    });

    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });

  it('shows an error alert when loading events fails', async () => {
    renderEventsPage({
      list: vi.fn().mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'Server unavailable')),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(/server unavailable/i);
  });

  it('searches and filters events via GET /api/events/search', async () => {
    const user = userEvent.setup();
    const { api } = renderEventsPage();
    await screen.findByText('Rock Night');

    await user.type(screen.getByLabelText(/search by name/i), 'Rock');
    await user.type(screen.getByLabelText(/venue/i), 'City');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    await user.type(screen.getByLabelText(/min price/i), '100');
    await user.type(screen.getByLabelText(/max price/i), '600');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Rock',
          venue: 'City',
          category: 'Music',
          minPrice: 100,
          maxPrice: 600,
          page: 1,
        }),
      );
    });
  });

  it('navigates between pages when pagination has multiple pages', async () => {
    const user = userEvent.setup();
    const listMock = vi.fn().mockResolvedValue({
      data: [sampleEvents[0]!],
      pagination: { page: 1, limit: 9, total: 15, totalPages: 2 },
    });
    renderEventsPage({ list: listMock });

    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /next/i }));

    await waitFor(() => {
      expect(listMock).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    });
  });

  it('filters by date range and rejects inverted price or date ranges client-side', async () => {
    const user = userEvent.setup();
    const { api } = renderEventsPage();
    await screen.findByText('Rock Night');

    await user.type(screen.getByLabelText(/min price/i), '500');
    await user.type(screen.getByLabelText(/max price/i), '100');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));
    expect(api.events.search).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /minimum price cannot exceed maximum price/i,
    );

    await user.click(screen.getByRole('button', { name: /reset/i }));
    await user.type(screen.getByLabelText(/from date/i), '2030-06-01T10:00');
    await user.type(screen.getByLabelText(/to date/i), '2030-06-30T22:00');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(api.events.search).toHaveBeenCalledWith(
        expect.objectContaining({
          from: expect.any(String),
          to: expect.any(String),
          page: 1,
        }),
      );
    });
  });
});

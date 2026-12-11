import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { AdminEventsPage } from '../../../src/pages/admin/AdminEventsPage';
import type { AdminApi, EventsApi } from '../../../src/services/api';
import { ApiError } from '../../../src/services/apiClient';
import type { AdminEventListItem } from '../../../src/types/api';
import { createTestApi, seedTestSession } from '../../helpers/authTestHelpers';

const upcomingEvent: AdminEventListItem = {
  id: 'evt-1',
  eventCode: 'JAZZ-2030',
  name: 'Blue Note Jazz Live',
  venue: 'Symphony Center',
  category: 'Music',
  description: 'An intimate evening of acoustic jazz and brass classics.',
  eventDateTime: '2030-08-15T19:30:00.000Z',
  ticketPrice: '85.00',
  totalSeats: 120,
  availableSeats: 40,
  createdAt: '2030-01-01T00:00:00.000Z',
  updatedAt: '2030-01-02T00:00:00.000Z',
  confirmedBookingsCount: 16,
  ticketsSold: 80,
  bookingRevenue: '6800.00',
};

const pastEvent: AdminEventListItem = {
  ...upcomingEvent,
  id: 'evt-2',
  eventCode: 'TECH-2020',
  name: 'Archive Tech Summit',
  venue: 'Civic Convention Center',
  category: 'Conference',
  eventDateTime: '2020-02-10T09:00:00.000Z',
  ticketPrice: '150.00',
  totalSeats: 200,
  availableSeats: 0,
  confirmedBookingsCount: 50,
  ticketsSold: 200,
  bookingRevenue: '30000.00',
};

function renderEventsAdmin(
  adminOverrides: Partial<AdminApi> = {},
  eventsOverrides: Partial<EventsApi> = {},
) {
  const listEvents = vi.fn().mockResolvedValue({
    data: [upcomingEvent, pastEvent],
    pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
  });
  const api = createTestApi({
    admin: {
      listEvents,
      ...adminOverrides,
    } as AdminApi,
    events: {
      list: vi.fn(),
      search: vi.fn(),
      getById: vi.fn(),
      create: vi.fn().mockResolvedValue({ event: upcomingEvent }),
      update: vi.fn().mockResolvedValue({ event: { ...upcomingEvent, name: 'Updated Jazz' } }),
      remove: vi.fn().mockResolvedValue(undefined),
      addSeats: vi.fn().mockResolvedValue({
        event: { ...upcomingEvent, totalSeats: 140, availableSeats: 60 },
      }),
      ...eventsOverrides,
    },
  });

  render(
    <AuthProvider api={api}>
      <MemoryRouter>
        <AdminEventsPage />
      </MemoryRouter>
    </AuthProvider>,
  );

  return { api, listEvents };
}

describe('AdminEventsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    seedTestSession('ADMIN');
  });

  it('lists upcoming and past events with seat inventory and booking revenue statistics', async () => {
    renderEventsAdmin();

    expect(await screen.findByText('Blue Note Jazz Live')).toBeInTheDocument();
    expect(screen.getByText('JAZZ-2030')).toBeInTheDocument();
    expect(screen.getByText('$6,800.00')).toBeInTheDocument();
    expect(screen.getByText('40 / 120')).toBeInTheDocument();

    expect(screen.getByText('Archive Tech Summit')).toBeInTheDocument();
    expect(screen.getByText('Past')).toBeInTheDocument();
    expect(screen.getByText('$30,000.00')).toBeInTheDocument();

    const editPastBtn = screen.getByRole('button', { name: /edit archive tech summit/i });
    const seatsPastBtn = screen.getByRole('button', { name: /add seats to archive tech summit/i });
    expect(editPastBtn).toBeDisabled();
    expect(seatsPastBtn).toBeDisabled();
  });

  it('searches by name or code and filters by status and category', async () => {
    const user = userEvent.setup();
    const { listEvents } = renderEventsAdmin();

    await screen.findByText('Blue Note Jazz Live');

    await user.type(screen.getByLabelText(/search events/i), 'JAZZ');
    await user.selectOptions(screen.getByLabelText(/status filter/i), 'upcoming');
    await user.type(screen.getByLabelText(/category filter/i), 'Music');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(listEvents).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        q: 'JAZZ',
        status: 'upcoming',
        category: 'Music',
      });
    });
  });

  it('views event details and creates an event after client-side validation', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ event: upcomingEvent });

    renderEventsAdmin({}, { create });
    await screen.findByText('Blue Note Jazz Live');

    // View details drawer/modal
    await user.click(screen.getByRole('button', { name: /view blue note jazz live/i }));
    expect(
      await screen.findByText(/an intimate evening of acoustic jazz and brass classics/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close details/i }));

    // Open Add Event modal and check validation before submitting valid payload
    await user.click(screen.getByRole('button', { name: /create event/i }));
    await user.click(screen.getByRole('button', { name: /^save event$/i }));
    expect(await screen.findByText(/event code must be 3-30/i)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/event code/i), 'NOVA-01');
    await user.type(screen.getByLabelText(/event name/i), 'Nova Concert');
    await user.type(screen.getByLabelText(/^venue/i), 'Grand Hall');
    await user.type(screen.getByLabelText(/^category$/i), 'Music');
    await user.type(screen.getByLabelText(/description/i), 'Live symphonic show');
    await user.type(screen.getByLabelText(/date & time/i), '2030-09-10T20:00');
    await user.type(screen.getByLabelText(/ticket price/i), '75');
    await user.type(screen.getByLabelText(/total seats/i), '250');
    await user.click(screen.getByRole('button', { name: /^save event$/i }));

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'NOVA-01',
          name: 'Nova Concert',
          totalSeats: 250,
          ticketPrice: 75,
        }),
      );
    });
  });

  it('edits an existing upcoming event without totalSeats and validates seat additions', async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue({ event: { ...upcomingEvent, name: 'Jazz Encore' } });
    const addSeats = vi.fn().mockResolvedValue({
      event: { ...upcomingEvent, totalSeats: 145, availableSeats: 65 },
    });

    renderEventsAdmin({}, { update, addSeats });
    await screen.findByText('Blue Note Jazz Live');

    // Edit existing upcoming event (without sending totalSeats)
    await user.click(screen.getByRole('button', { name: /edit blue note jazz live/i }));
    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Jazz Encore');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith(
        'evt-1',
        expect.objectContaining({ name: 'Jazz Encore' }),
      );
    });
    expect(update.mock.calls[0][1]).not.toHaveProperty('totalSeats');

    // Add seats validation & submission
    await user.click(screen.getByRole('button', { name: /add seats to blue note jazz live/i }));
    const seatsInput = screen.getByLabelText(/additional seats/i);
    await user.type(seatsInput, '0');
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));
    expect(await screen.findByText(/positive whole number/i)).toBeInTheDocument();

    await user.clear(seatsInput);
    await user.type(seatsInput, '25');
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));
    await waitFor(() => {
      expect(addSeats).toHaveBeenCalledWith('evt-1', 25);
    });
  });

  it('confirms deletion and displays backend error if event already has bookings', async () => {
    const user = userEvent.setup();
    const remove = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(409, 'EVENT_HAS_BOOKINGS', 'Event has active bookings'))
      .mockResolvedValueOnce(undefined);

    renderEventsAdmin({}, { remove });
    await screen.findByText('Blue Note Jazz Live');

    await user.click(screen.getByRole('button', { name: /delete blue note jazz live/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/delete event/i);
    await user.click(screen.getByRole('button', { name: /^confirm delete$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/event has active bookings/i);
  });

  it('shows empty and error states gracefully', async () => {
    const listEvents = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, 'SERVER_ERROR', 'Events query failed'))
      .mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    const user = userEvent.setup();

    renderEventsAdmin({ listEvents });

    expect(await screen.findByRole('alert')).toHaveTextContent(/events query failed/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/no events match/i)).toBeInTheDocument();
  });
});
